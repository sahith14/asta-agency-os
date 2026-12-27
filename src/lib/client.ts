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
 * Binary upload via XMLHttpRequest — unlike fetch it reports real upload
 * progress (so large videos show a % instead of a spinner that may look
 * stuck) and carries a hard timeout so a stalled proxy/gateway can never
 * leave the UI in "Uploading…" forever.
 */
export function uploadFile(
  path: string,
  file: File,
  onProgress?: (pct: number) => void,
  timeoutMs = 5 * 60 * 1000,
  extraFields?: Record<string, string>,
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', path)
    xhr.timeout = timeoutMs
    xhr.responseType = 'text'

    const token = getStoredToken()
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)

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
      } else {
        reject(new ApiError(data.error ?? `Upload failed (${xhr.status})`, xhr.status))
      }
    }

    const fd = new FormData()
    fd.append('file', file)
    if (extraFields) {
      for (const [k, v] of Object.entries(extraFields)) fd.append(k, v)
    }
    xhr.send(fd)
  })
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
  PLANNED: 'bg-stone-100 text-stone-700 border-stone-200',
  SCHEDULED: 'bg-sky-50 text-sky-700 border-sky-200',
  SHOT: 'bg-teal-50 text-teal-700 border-teal-200',
  FOOTAGE_READY: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  EDITING: 'bg-amber-50 text-amber-700 border-amber-200',
  INTERNAL_REVIEW: 'bg-orange-50 text-orange-700 border-orange-200',
  CLIENT_REVIEW: 'bg-purple-50 text-purple-700 border-purple-200',
  REVISION_REQUIRED: 'bg-rose-50 text-rose-700 border-rose-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DELIVERED: 'bg-green-100 text-green-800 border-green-300',
  CANCELLED: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  DISCOVERY: 'bg-stone-100 text-stone-700 border-stone-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-700 border-amber-200',
  REVIEW: 'bg-purple-50 text-purple-700 border-purple-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ON_HOLD: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  TODO: 'bg-stone-100 text-stone-700 border-stone-200',
  BLOCKED: 'bg-rose-50 text-rose-700 border-rose-200',
  DONE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DRAFT: 'bg-stone-100 text-stone-700 border-stone-200',
  SENT: 'bg-sky-50 text-sky-700 border-sky-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OVERDUE: 'bg-rose-50 text-rose-700 border-rose-200',
  VOID: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  PENDING_INTERNAL: 'bg-orange-50 text-orange-700 border-orange-200',
  PENDING_CLIENT: 'bg-purple-50 text-purple-700 border-purple-200',
  INTERNAL_REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  CLIENT_REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  SUPERSEDED: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  OPEN: 'bg-amber-50 text-amber-700 border-amber-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CLOSED: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  URGENT: 'bg-rose-100 text-rose-800 border-rose-300',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  MEDIUM: 'bg-stone-100 text-stone-700 border-stone-200',
  LOW: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  APPROVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
}

export { ROLE_LABELS } from './constants'
import { ROLE_LABELS as _ROLE_LABELS } from './constants'
export const ROLE_LABEL_MAP = _ROLE_LABELS
