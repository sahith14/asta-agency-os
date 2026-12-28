import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * UNIFIED OBJECT STORAGE ADAPTER — Cloudflare R2 (S3-compatible) + local dev
 * ─────────────────────────────────────────────────────────────────────────────
 * Single reusable interface for Portfolio, Videos, Deliverables, Media Library,
 * Galaxy attachments, and Website project assets.
 *
 * Uses pure Node.js `crypto` AWS Signature Version 4 (no extra SDK bloat):
 *   - R2_ACCOUNT_ID          Cloudflare account ID
 *   - R2_ACCESS_KEY_ID       R2 API token access key ID
 *   - R2_SECRET_ACCESS_KEY   R2 API token secret access key
 *   - R2_BUCKET_NAME         Target R2 bucket name
 *   - R2_PUBLIC_BASE_URL     Optional public custom domain / r2.dev URL for
 *                            publicly readable assets (portfolio bucket only)
 *   - R2_ENDPOINT_OVERRIDE   Optional custom S3 endpoint (local mock testing only)
 *
 * Never expose R2 credentials or raw presigned URLs in logs or client bundles.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type StorageBucket = 'portfolio' | 'versions' | 'galaxy' | 'media'

export interface R2Config {
  accountId: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  endpoint: string
  publicBaseUrl: string | null
  region: string
}

export interface PresignedPut {
  url: string
  method: 'PUT'
  headers: Record<string, string>
  expiresInSec: number
}

export interface ObjectHead {
  exists: boolean
  sizeBytes: number
  contentType: string | null
  etag: string | null
}

export interface UploadIntentPayload {
  userId: string
  bucket: StorageBucket
  key: string
  maxBytes: number
  expectedKind: 'image' | 'video' | 'audio' | 'document' | 'archive'
  originalName: string
  storage: 'r2' | 'local'
  exp: number // unix seconds
}

const VALID_BUCKETS = new Set<StorageBucket>(['portfolio', 'versions', 'galaxy', 'media'])

export function isValidStorageBucket(b: string): b is StorageBucket {
  return VALID_BUCKETS.has(b as StorageBucket)
}

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim()
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.R2_BUCKET_NAME?.trim()
  if (!accessKeyId || !secretAccessKey || !bucket) return null
  const override = process.env.R2_ENDPOINT_OVERRIDE?.trim()
  if (!accountId && !override) return null
  const endpoint = (override || `https://${accountId}.r2.cloudflarestorage.com`).replace(/\/+$/, '')
  const rawPublicBase = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') || null
  // Guardrail: never treat the private S3 API endpoint (*.r2.cloudflarestorage.com)
  // as a public browser URL — keep serving through /api/uploads/<bucket>/<file> proxy.
  const isPrivateS3Endpoint = rawPublicBase ? /\.r2\.cloudflarestorage\.com(?:\/|$)/i.test(rawPublicBase) : false
  if (isPrivateS3Endpoint) {
    console.warn('[storage] Ignoring R2_PUBLIC_BASE_URL because it points to the private S3 API endpoint (*.r2.cloudflarestorage.com). Leave it empty for private buckets or set a public custom domain/r2.dev URL.')
  }
  const publicBaseUrl = rawPublicBase && !isPrivateS3Endpoint ? rawPublicBase : null
  return {
    accountId: accountId || 'custom',
    accessKeyId,
    secretAccessKey,
    bucket,
    endpoint,
    publicBaseUrl,
    region: 'auto',
  }
}

export function r2Configured(): boolean {
  return getR2Config() !== null
}

export function activeStorageMode(): 'r2' | 'local' {
  return r2Configured() ? 'r2' : 'local'
}

// ── AWS Signature Version 4 helpers ──────────────────────────────────────────

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex')
}

function hmac(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest()
}

function awsEncode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
}

function encodeObjectKey(key: string): string {
  return key.split('/').map(awsEncode).join('/')
}

function amzDates(now = new Date()): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  return { amzDate: iso, dateStamp: iso.slice(0, 8) }
}

function signingKey(secretKey: string, dateStamp: string, region: string, service = 's3'): Buffer {
  const kDate = hmac(`AWS4${secretKey}`, dateStamp)
  const kRegion = hmac(kDate, region)
  const kService = hmac(kRegion, service)
  return hmac(kService, 'aws4_request')
}

function buildObjectUrl(cfg: R2Config, key: string): URL {
  const base = new URL(cfg.endpoint)
  const prefix = base.pathname.replace(/\/+$/, '')
  base.pathname = `${prefix}/${awsEncode(cfg.bucket)}/${encodeObjectKey(key)}`
  return base
}

/** Generate a short-lived SigV4 presigned PUT URL for direct browser → R2 upload. */
export function presignPutObject(
  cfg: R2Config,
  key: string,
  contentType: string,
  expiresInSec = 600,
): PresignedPut {
  const clampedExp = Math.max(60, Math.min(3600, Math.floor(expiresInSec)))
  const url = buildObjectUrl(cfg, key)
  const { amzDate, dateStamp } = amzDates()
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`
  const canonicalHeaders = `content-type:${contentType.trim()}\nhost:${url.host}\n`
  const signedHeaders = 'content-type;host'

  const params: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(clampedExp)],
    ['X-Amz-SignedHeaders', signedHeaders],
  ]
  params.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  const canonicalQuery = params.map(([k, v]) => `${awsEncode(k)}=${awsEncode(v)}`).join('&')

  const canonicalRequest = [
    'PUT',
    url.pathname,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n')

  const signature = crypto
    .createHmac('sha256', signingKey(cfg.secretAccessKey, dateStamp, cfg.region))
    .update(stringToSign)
    .digest('hex')

  url.search = `${canonicalQuery}&X-Amz-Signature=${signature}`
  return {
    url: url.toString(),
    method: 'PUT',
    headers: { 'Content-Type': contentType.trim() },
    expiresInSec: clampedExp,
  }
}

function signedRequestHeaders(
  cfg: R2Config,
  method: string,
  url: URL,
  extraHeaders: Record<string, string> = {},
): Record<string, string> {
  const { amzDate, dateStamp } = amzDates()
  const payloadHash = sha256Hex('')
  const headerMap: Record<string, string> = {
    host: url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  }
  for (const [k, v] of Object.entries(extraHeaders)) {
    headerMap[k.toLowerCase()] = v.trim()
  }
  const sortedKeys = Object.keys(headerMap).sort()
  const canonicalHeaders = sortedKeys.map(k => `${k}:${headerMap[k]}\n`).join('')
  const signedHeaders = sortedKeys.join(';')
  const canonicalRequest = [
    method.toUpperCase(),
    url.pathname,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n')
  const signature = crypto
    .createHmac('sha256', signingKey(cfg.secretAccessKey, dateStamp, cfg.region))
    .update(stringToSign)
    .digest('hex')

  const out: Record<string, string> = {
    ...extraHeaders,
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
    Authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  }
  return out
}

export async function r2HeadObject(cfg: R2Config, key: string): Promise<ObjectHead> {
  const url = buildObjectUrl(cfg, key)
  const headers = signedRequestHeaders(cfg, 'HEAD', url)
  const res = await fetch(url.toString(), { method: 'HEAD', headers, signal: AbortSignal.timeout(10_000) })
  if (res.status === 404) {
    return { exists: false, sizeBytes: 0, contentType: null, etag: null }
  }
  if (!res.ok) {
    throw new Error(`R2 HEAD failed (HTTP ${res.status})`)
  }
  return {
    exists: true,
    sizeBytes: Number(res.headers.get('content-length') ?? 0),
    contentType: res.headers.get('content-type'),
    etag: res.headers.get('etag'),
  }
}

export async function r2GetObjectRange(
  cfg: R2Config,
  key: string,
  start: number,
  end: number,
): Promise<Buffer> {
  const url = buildObjectUrl(cfg, key)
  const headers = signedRequestHeaders(cfg, 'GET', url, { Range: `bytes=${start}-${end}` })
  const res = await fetch(url.toString(), { method: 'GET', headers, signal: AbortSignal.timeout(10_000) })
  if (res.status !== 200 && res.status !== 206) {
    throw new Error(`R2 Range GET failed (HTTP ${res.status})`)
  }
  return Buffer.from(await res.arrayBuffer())
}

export async function r2DeleteObject(cfg: R2Config, key: string): Promise<void> {
  const url = buildObjectUrl(cfg, key)
  const headers = signedRequestHeaders(cfg, 'DELETE', url)
  await fetch(url.toString(), { method: 'DELETE', headers, signal: AbortSignal.timeout(10_000) }).catch(() => {})
}

export async function r2FetchObject(
  cfg: R2Config,
  key: string,
  method: 'GET' | 'HEAD' = 'GET',
  rangeHeader?: string | null,
): Promise<Response> {
  const url = buildObjectUrl(cfg, key)
  const extra: Record<string, string> = {}
  if (rangeHeader) extra.Range = rangeHeader
  const headers = signedRequestHeaders(cfg, method, url, extra)
  return fetch(url.toString(), {
    method,
    headers,
    signal: AbortSignal.timeout(method === 'HEAD' ? 10_000 : 30_000),
  })
}

// ── Public / Serving URL resolution ──────────────────────────────────────────

export function resolveStorageUrl(bucket: StorageBucket, key: string, storage: 'r2' | 'local'): string {
  const filename = key.split('/').slice(1).join('/')
  if (storage === 'r2' && bucket === 'portfolio') {
    const cfg = getR2Config()
    if (cfg?.publicBaseUrl) {
      return `${cfg.publicBaseUrl}/${key}`
    }
  }
  return `/api/uploads/${bucket}/${filename}`
}

// ── HMAC-signed upload intent tokens (prevents key/size/bucket tampering) ────

function getIntentSecret(): string {
  // Never hardcoded secret — derive from env secret or ephemeral per-process CSPRNG
  const g = globalThis as typeof globalThis & { __astaUploadIntentSecret?: string }
  if (process.env.UPLOAD_SIGNING_SECRET?.trim()) return process.env.UPLOAD_SIGNING_SECRET.trim()
  if (process.env.SESSION_SECRET?.trim()) return process.env.SESSION_SECRET.trim()
  if (process.env.CRON_SECRET?.trim()) return process.env.CRON_SECRET.trim()
  if (process.env.R2_SECRET_ACCESS_KEY?.trim()) {
    return crypto.createHash('sha256').update(`asta-upload-intent:${process.env.R2_SECRET_ACCESS_KEY}`).digest('hex')
  }
  if (!g.__astaUploadIntentSecret) {
    g.__astaUploadIntentSecret = crypto.randomBytes(32).toString('hex')
  }
  return g.__astaUploadIntentSecret
}

export function signUploadIntent(payload: UploadIntentPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto.createHmac('sha256', getIntentSecret()).update(body).digest('base64url')
  return `${body}.${sig}`
}

export function verifyUploadIntent(token: string): UploadIntentPayload | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [body, sig] = parts
  const expected = crypto.createHmac('sha256', getIntentSecret()).update(body).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as UploadIntentPayload
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) return null
    if (!parsed.userId || !parsed.key || !isValidStorageBucket(parsed.bucket)) return null
    return parsed
  } catch {
    return null
  }
}

// ── Local filesystem adapter helpers ─────────────────────────────────────────

export function localFilePathForKey(key: string): string | null {
  const parts = key.split('/')
  if (parts.length !== 2) return null
  const [bucket, filename] = parts
  if (!isValidStorageBucket(bucket)) return null
  if (!filename || filename === '.' || filename === '..' || !/^[a-zA-Z0-9._-]+$/.test(filename)) return null
  const baseDir = path.resolve(process.cwd(), 'public', 'uploads', bucket)
  const resolved = path.resolve(baseDir, filename)
  if (!resolved.startsWith(baseDir + path.sep)) return null
  return resolved
}

export function readLocalRange(filePath: string, start: number, end: number): Buffer {
  const len = Math.max(0, end - start + 1)
  const buf = Buffer.allocUnsafe(len)
  const fd = fs.openSync(filePath, 'r')
  try {
    const read = fs.readSync(fd, buf, 0, len, start)
    return buf.subarray(0, read)
  } finally {
    fs.closeSync(fd)
  }
}

/**
 * Parse an asset URL owned by this application into its storage object key.
 * Returns null for arbitrary external URLs or unknown paths so deletion can
 * never touch assets we do not own.
 */
export function parseOwnedStorageKey(
  bucket: StorageBucket,
  url: string | null | undefined,
): string | null {
  const raw = url?.trim()
  if (!raw || raw.includes('..') || /[\r\n\0]/.test(raw)) return null
  const clean = raw.split('?')[0]

  const apiPrefix = `/api/uploads/${bucket}/`
  const legacyPrefix = `/uploads/${bucket}/`
  let filename: string | null = null

  if (clean.startsWith(apiPrefix)) {
    filename = clean.slice(apiPrefix.length)
  } else if (clean.startsWith(legacyPrefix)) {
    filename = clean.slice(legacyPrefix.length)
  } else {
    const r2PublicBase = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '')
    if (bucket === 'portfolio' && r2PublicBase && clean.startsWith(`${r2PublicBase}/portfolio/`)) {
      filename = clean.slice(`${r2PublicBase}/portfolio/`.length)
    }
  }

  if (!filename || filename.includes('/') || !/^[a-zA-Z0-9._-]+$/.test(filename)) return null
  return `${bucket}/${filename}`
}

/**
 * Safely delete an owned asset from local disk and/or R2.
 * Missing files and unowned external URLs are silently ignored.
 */
export async function deleteOwnedStorageAsset(
  bucket: StorageBucket,
  url: string | null | undefined,
): Promise<{ deletedLocal: boolean; deletedR2: boolean }> {
  const key = parseOwnedStorageKey(bucket, url)
  if (!key) return { deletedLocal: false, deletedR2: false }

  let deletedLocal = false
  let deletedR2 = false

  const filePath = localFilePathForKey(key)
  if (filePath && fs.existsSync(filePath)) {
    try {
      const baseDir = path.dirname(filePath)
      const realBase = fs.realpathSync(baseDir)
      const realFile = fs.realpathSync(filePath)
      if (realFile.startsWith(realBase + path.sep)) {
        fs.rmSync(realFile, { force: true })
        deletedLocal = true
      }
    } catch {
      // Best-effort cleanup; never fail DB delete
    }
  }

  const r2 = getR2Config()
  if (r2) {
    try {
      await r2DeleteObject(r2, key)
      deletedR2 = true
    } catch {
      // Best-effort cleanup
    }
  }

  return { deletedLocal, deletedR2 }
}
