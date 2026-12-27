'use client'

import { formatMoney } from '@/lib/currency'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/**
 * Session token storage (Bearer fallback).
 * Embedded contexts (preview-panel iframes) may withhold SameSite=Lax cookies or
 * block third-party cookies entirely — the Authorization header keeps auth working there.
 * The token originates from the login response over the same origin.
 */
const TOKEN_KEY = 'agencyos_session_token'

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // storage unavailable — cookie-only mode
  }
}

/** Authenticated fetch helper — returns parsed JSON or throws ApiError */
export async function api<T = unknown>(path: string, options?: { method?: string; body?: unknown }): Promise<T> {
  const headers: Record<string, string> = {}
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getStoredToken()
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(path, {
    method: options?.method ?? 'GET',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    credentials: 'same-origin',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    // Stale/revoked session — clear the stored token and bounce the user to
    // the sign-in page with an explanation, instead of leaving a zombie UI
    // where every save fails with a cryptic "Authentication required".
    if (res.status === 401 && !path.startsWith('/api/auth/')) {
      setStoredToken(null)
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        window.location.href = '/login?expired=1'
      }
    }
    throw new ApiError((data as { error?: string }).error ?? `Request failed (${res.status})`, res.status)
  }
  return data as T
}

export interface UploadResult {
  url: string
  kind: string
  sizeBytes: number
  originalName: string
}

/**
 * Binary upload via XMLHttpRequest — reports real upload progress and carries
 * a hard timeout. Uses the HttpOnly `agencyos_session` cookie by default
 * (`withCredentials = true`) so stale legacy localStorage Bearer tokens cannot
 * trigger false 401 errors. If an explicit Bearer token is requested and
 * rejected with 401, clears it and retries once cookie-only.
 */
export function uploadFile(
  path: string,
  file: File,
  onProgress?: (pct: number) => void,
  timeoutMs = 5 * 60 * 1000,
  extraFields?: Record<string, string>,
  options?: { bearerToken?: string | null },
): Promise<UploadResult> {
  const sendOnce = (bearerToken: string | null, allowCookieRetry: boolean): Promise<UploadResult> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', path)
      xhr.withCredentials = true
      xhr.timeout = timeoutMs
      xhr.responseType = 'text'

      if (bearerToken) xhr.setRequestHeader('Authorization', `Bearer ${bearerToken}`)

      xhr.upload.onprogress = e => {
        if (e.lengthComputable && onProgress) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)))
      }
      xhr.upload.onerror = () => reject(new ApiError('Network error while uploading — check your connection and try again', 0))
      xhr.onerror = () => reject(new ApiError('Network error while uploading — check your connection and try again', 0))
      xhr.ontimeout = () => reject(new ApiError('Upload timed out — the file may be too large for a slow connection', 0))
      xhr.onabort = () => reject(new ApiError('Upload cancelled', 0))
      xhr.onload = () => {
        let data: { url?: string; kind?: string; sizeBytes?: number; originalName?: string; error?: string } = {}
        try { data = JSON.parse(xhr.responseText) } catch { /* non-JSON */ }
        if (xhr.status >= 200 && xhr.status < 300 && data.url) {
          onProgress?.(100)
          resolve({
            url: data.url,
            kind: data.kind ?? 'file',
            sizeBytes: data.sizeBytes ?? file.size,
            originalName: data.originalName ?? file.name,
          })
          return
        }
        if (xhr.status === 401 && allowCookieRetry && bearerToken) {
          setStoredToken(null)
          sendOnce(null, false).then(resolve, reject)
          return
        }
        if (xhr.status === 401 && !path.startsWith('/api/auth/')) {
          setStoredToken(null)
          if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
            window.location.href = '/login?expired=1'
          }
        }
        reject(new ApiError(data.error ?? `Upload failed (${xhr.status})`, xhr.status))
      }

      const fd = new FormData()
      fd.append('file', file)
      if (extraFields) {
        for (const [k, v] of Object.entries(extraFields)) fd.append(k, v)
      }
      // Do NOT set Content-Type manually so the browser emits the multipart boundary.
      xhr.send(fd)
    })

  const explicitBearer = options?.bearerToken?.trim() || null
  return sendOnce(explicitBearer, Boolean(explicitBearer))
}

export interface DirectUploadResult extends UploadResult {
  key: string
  bucket: 'portfolio' | 'versions' | 'galaxy' | 'media'
  storage: 'r2' | 'local'
  mime: string
}

/**
 * Direct object-storage upload (Cloudflare R2 presigned PUT in production;
 * signed local-dev sink automatically when R2 env vars are absent):
 *   1. POST /api/uploads/presign   — server validates auth, role, MIME & size
 *   2. PUT presigned URL (R2) OR POST /api/uploads/local (dev) with XHR progress
 *   3. POST /api/uploads/complete  — server verifies object size & magic bytes
 */
export async function uploadFileDirect(
  bucket: 'portfolio' | 'versions' | 'galaxy' | 'media',
  file: File,
  onProgress?: (pct: number) => void,
  timeoutMs = 10 * 60 * 1000,
): Promise<DirectUploadResult> {
  const presign = await api<{
    storage: 'r2' | 'local'
    uploadUrl: string
    method: 'PUT' | 'POST'
    headers: Record<string, string>
    uploadToken: string
  }>('/api/uploads/presign', {
    method: 'POST',
    body: {
      bucket,
      originalName: file.name,
      contentType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
    },
  })

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(presign.method, presign.uploadUrl)
    xhr.timeout = timeoutMs
    xhr.withCredentials = presign.storage === 'local'
    if (presign.storage === 'r2') {
      for (const [k, v] of Object.entries(presign.headers)) {
        xhr.setRequestHeader(k, v)
      }
    }
    xhr.upload.onprogress = e => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.min(95, Math.round((e.loaded / e.total) * 95)))
      }
    }
    xhr.upload.onerror = () => reject(new ApiError('Network error while uploading file', 0))
    xhr.onerror = () => reject(new ApiError('Network error while uploading file', 0))
    xhr.ontimeout = () => reject(new ApiError('Upload timed out', 0))
    xhr.onabort = () => reject(new ApiError('Upload cancelled', 0))
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(98)
        resolve()
        return
      }
      let msg = `Direct upload failed (${xhr.status})`
      try {
        const parsed = JSON.parse(xhr.responseText) as { error?: string }
        if (parsed.error) msg = parsed.error
      } catch { /* XML or empty body from object store */ }
      reject(new ApiError(msg, xhr.status))
    }
    if (presign.storage === 'local') {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('uploadToken', presign.uploadToken)
      xhr.send(fd)
    } else {
      xhr.send(file)
    }
  })

  const completed = await api<DirectUploadResult>('/api/uploads/complete', {
    method: 'POST',
    body: { uploadToken: presign.uploadToken },
  })
  onProgress?.(100)
  return completed
}

export function fmtDate(d?: string | Date | null): string {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function fmtDateTime(d?: string | Date | null): string {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function fmtMoney(v?: number | null): string {
  return formatMoney(v)
}

export const STATUS_COLORS: Record<string, string> = {
  PLANNED: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
  SCHEDULED: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  SHOT: 'bg-teal-500/15 text-teal-300 border-teal-500/25',
  FOOTAGE_READY: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
  EDITING: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  INTERNAL_REVIEW: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
  CLIENT_REVIEW: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
  REVISION_REQUIRED: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  APPROVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  DELIVERED: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/35',
  CANCELLED: 'bg-[#181818] text-[#737373] border-[#292929]',
  DISCOVERY: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
  IN_PROGRESS: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  REVIEW: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
  COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  ON_HOLD: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
  TODO: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
  BLOCKED: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  DONE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  DRAFT: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
  SENT: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  PAID: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  OVERDUE: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  VOID: 'bg-[#181818] text-[#737373] border-[#292929]',
  PENDING_INTERNAL: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
  PENDING_CLIENT: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
  INTERNAL_REJECTED: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  CLIENT_REJECTED: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  SUPERSEDED: 'bg-[#181818] text-[#737373] border-[#292929]',
  OPEN: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  RESOLVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  CLOSED: 'bg-[#181818] text-[#737373] border-[#292929]',
  URGENT: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
  HIGH: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
  MEDIUM: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
  LOW: 'bg-[#141414] text-[#737373] border-[#292929]',
  PENDING: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  APPROVE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  REJECTED: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
}

export { ROLE_LABELS } from './constants'
import { ROLE_LABELS as _ROLE_LABELS } from './constants'
export const ROLE_LABEL_MAP = _ROLE_LABELS
