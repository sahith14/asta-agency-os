import { NextRequest } from 'next/server'
import { randomUUID } from 'crypto'
import { z } from 'zod'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { rateLimitAll } from '@/lib/rate-limit'
import {
  activeStorageMode,
  getR2Config,
  presignPutObject,
  signUploadIntent,
  type StorageBucket,
} from '@/lib/storage'
import { sanitizeDisplayFilename } from '@/lib/upload-security'

const PORTFOLIO_ROLES = ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'] as const
const MB = 1024 * 1024

interface AllowedMimeSpec {
  ext: string
  kind: 'image' | 'video' | 'audio' | 'document' | 'archive'
  maxBytes: number
  buckets: readonly StorageBucket[]
}

const ALLOWED_MIMES: Record<string, AllowedMimeSpec> = {
  'video/mp4': { ext: 'mp4', kind: 'video', maxBytes: 250 * MB, buckets: ['portfolio', 'versions', 'galaxy', 'media'] },
  'video/webm': { ext: 'webm', kind: 'video', maxBytes: 250 * MB, buckets: ['portfolio', 'versions', 'galaxy', 'media'] },
  'video/quicktime': { ext: 'mov', kind: 'video', maxBytes: 250 * MB, buckets: ['portfolio', 'versions', 'galaxy', 'media'] },
  'image/jpeg': { ext: 'jpg', kind: 'image', maxBytes: 12 * MB, buckets: ['portfolio', 'versions', 'galaxy', 'media'] },
  'image/png': { ext: 'png', kind: 'image', maxBytes: 12 * MB, buckets: ['portfolio', 'versions', 'galaxy', 'media'] },
  'image/webp': { ext: 'webp', kind: 'image', maxBytes: 12 * MB, buckets: ['portfolio', 'versions', 'galaxy', 'media'] },
  'image/gif': { ext: 'gif', kind: 'image', maxBytes: 12 * MB, buckets: ['portfolio', 'galaxy', 'media'] },
  'audio/mpeg': { ext: 'mp3', kind: 'audio', maxBytes: 25 * MB, buckets: ['galaxy', 'media'] },
  'audio/wav': { ext: 'wav', kind: 'audio', maxBytes: 25 * MB, buckets: ['galaxy', 'media'] },
  'audio/ogg': { ext: 'ogg', kind: 'audio', maxBytes: 25 * MB, buckets: ['galaxy', 'media'] },
  'audio/mp4': { ext: 'm4a', kind: 'audio', maxBytes: 25 * MB, buckets: ['galaxy', 'media'] },
  'application/pdf': { ext: 'pdf', kind: 'document', maxBytes: 25 * MB, buckets: ['galaxy', 'media'] },
  'application/zip': { ext: 'zip', kind: 'archive', maxBytes: 32 * MB, buckets: ['galaxy', 'media'] },
  'text/plain': { ext: 'txt', kind: 'document', maxBytes: 5 * MB, buckets: ['galaxy', 'media'] },
  'text/csv': { ext: 'csv', kind: 'document', maxBytes: 5 * MB, buckets: ['galaxy', 'media'] },
  'text/markdown': { ext: 'md', kind: 'document', maxBytes: 5 * MB, buckets: ['galaxy', 'media'] },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: 'docx', kind: 'document', maxBytes: 25 * MB, buckets: ['galaxy', 'media'] },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { ext: 'xlsx', kind: 'document', maxBytes: 25 * MB, buckets: ['galaxy', 'media'] },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': { ext: 'pptx', kind: 'document', maxBytes: 25 * MB, buckets: ['galaxy', 'media'] },
}

const presignSchema = z.object({
  bucket: z.enum(['portfolio', 'versions', 'galaxy', 'media']),
  originalName: z.string().trim().min(1).max(180),
  contentType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().int().positive().max(250 * MB),
})

/**
 * POST /api/uploads/presign — Step A of direct object upload.
 * Validates session, role permissions, MIME allowlist, and size ceiling;
 * generates a server-controlled object key and returns either:
 *   - short-lived Cloudflare R2 SigV4 presigned PUT URL (when R2 is configured), OR
 *   - signed local-dev upload endpoint (`/api/uploads/local`) when R2 env vars are absent.
 */
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  const rl = rateLimitAll(`upload-presign:${user.userId}`, [{ limit: 30, windowMs: 60_000 }])
  if (!rl.ok) return jsonError('Too many upload requests — please wait a moment', 429)

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return jsonError('Invalid JSON body', 400)
  }

  const parsed = presignSchema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    return jsonError(`Invalid input: ${first?.path?.join('.') ?? 'body'} — ${first?.message ?? 'validation failed'}`, 400)
  }

  const { bucket, contentType, sizeBytes } = parsed.data
  if (bucket === 'portfolio' && !user.roles.some(r => (PORTFOLIO_ROLES as readonly string[]).includes(r))) {
    return jsonError('You do not have permission to upload portfolio media', 403)
  }

  const normalizedMime = contentType.split(';')[0].trim().toLowerCase()
  const spec = ALLOWED_MIMES[normalizedMime]
  if (!spec || !spec.buckets.includes(bucket)) {
    return jsonError(`Unsupported file type "${normalizedMime}" for bucket "${bucket}"`, 415)
  }

  // Keep local-mode ceiling conservative (64 MB video / 8 MB portfolio image) so dev RAM stays bounded.
  const storage = activeStorageMode()
  const effectiveMaxBytes = storage === 'local'
    ? spec.kind === 'video'
      ? Math.min(spec.maxBytes, 64 * MB)
      : bucket === 'portfolio' && spec.kind === 'image'
        ? 8 * MB
        : spec.maxBytes
    : bucket === 'portfolio' && spec.kind === 'image'
      ? 8 * MB
      : spec.maxBytes

  if (sizeBytes > effectiveMaxBytes) {
    return jsonError(
      `File is ${(sizeBytes / MB).toFixed(1)} MB — limit for ${spec.kind} in ${storage} mode is ${Math.round(effectiveMaxBytes / MB)} MB`,
      413,
    )
  }

  const safeName = sanitizeDisplayFilename(parsed.data.originalName)
  const key = `${bucket}/${randomUUID()}.${spec.ext}`
  const expiresInSec = 600
  const exp = Math.floor(Date.now() / 1000) + expiresInSec

  const uploadToken = signUploadIntent({
    userId: user.userId,
    bucket,
    key,
    maxBytes: effectiveMaxBytes,
    expectedKind: spec.kind,
    originalName: safeName,
    storage,
    exp,
  })

  if (storage === 'r2') {
    const cfg = getR2Config()!
    const presigned = presignPutObject(cfg, key, normalizedMime, expiresInSec)
    // Never log raw presigned URLs or credentials.
    return json({
      storage: 'r2',
      uploadUrl: presigned.url,
      method: presigned.method,
      headers: presigned.headers,
      key,
      bucket,
      expiresInSec: presigned.expiresInSec,
      uploadToken,
    })
  }

  return json({
    storage: 'local',
    uploadUrl: '/api/uploads/local',
    method: 'POST',
    headers: {},
    key,
    bucket,
    expiresInSec,
    uploadToken,
  })
}
