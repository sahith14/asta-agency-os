import { NextRequest } from 'next/server'
import fs from 'fs'
import path from 'path'
import { z } from 'zod'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import {
  getR2Config,
  localFilePathForKey,
  r2DeleteObject,
  r2GetObjectRange,
  r2HeadObject,
  readLocalRange,
  resolveStorageUrl,
  verifyUploadIntent,
} from '@/lib/storage'
import { detectGalaxyAttachment, detectMediaSignature } from '@/lib/upload-security'

const PORTFOLIO_ROLES = ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'] as const

const completeSchema = z.object({
  uploadToken: z.string().min(10).max(2048),
})

/**
 * POST /api/uploads/complete — Step C of direct object upload.
 * Verifies the authenticated caller owns the signed upload intent, confirms
 * the object exists with an allowed actual size, validates leading magic bytes
 * server-side (never trusting client MIME or size), deletes invalid objects,
 * and returns the canonical asset URL.
 */
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return jsonError('Invalid JSON body', 400)
  }

  const parsed = completeSchema.safeParse(raw)
  if (!parsed.success) return jsonError('Invalid upload token', 400)

  const intent = verifyUploadIntent(parsed.data.uploadToken)
  if (!intent) return jsonError('Upload token is invalid or expired', 400)
  if (intent.userId !== user.userId) return jsonError('Upload token does not belong to this user', 403)
  if (intent.bucket === 'portfolio' && !user.roles.some(r => (PORTFOLIO_ROLES as readonly string[]).includes(r))) {
    return jsonError('You do not have permission to complete portfolio uploads', 403)
  }

  if (intent.storage === 'r2') {
    const cfg = getR2Config()
    if (!cfg) return jsonError('R2 storage is not configured', 503)

    let head
    try {
      head = await r2HeadObject(cfg, intent.key)
    } catch {
      return jsonError('Could not verify uploaded object in storage', 502)
    }
    if (!head.exists) return jsonError('Uploaded object not found in storage', 404)
    if (head.sizeBytes <= 0) {
      await r2DeleteObject(cfg, intent.key)
      return jsonError('Uploaded file is empty', 400)
    }
    if (head.sizeBytes > intent.maxBytes) {
      await r2DeleteObject(cfg, intent.key)
      return jsonError(`Uploaded file exceeds limit (${Math.round(intent.maxBytes / 1024 / 1024)} MB)`, 413)
    }

    let sample: Buffer
    try {
      sample = await r2GetObjectRange(cfg, intent.key, 0, Math.min(head.sizeBytes - 1, 8191))
    } catch {
      return jsonError('Could not read uploaded object signature', 502)
    }

    const verified = intent.bucket === 'portfolio' || intent.bucket === 'versions'
      ? detectMediaSignature(sample)
      : detectGalaxyAttachment(sample, intent.originalName)

    if (!verified || verified.kind !== intent.expectedKind) {
      await r2DeleteObject(cfg, intent.key)
      return jsonError('Uploaded file content failed server signature verification', 415)
    }

    const url = resolveStorageUrl(intent.bucket, intent.key, 'r2')
    if (intent.bucket === 'portfolio') {
      await audit(
        { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
        'PORTFOLIO_MEDIA_UPLOADED',
        'PortfolioItem',
        url,
        `Uploaded ${verified.kind} "${intent.originalName}" (${(head.sizeBytes / 1024 / 1024).toFixed(1)} MB) to R2`,
      )
    }

    return json({
      url,
      key: intent.key,
      bucket: intent.bucket,
      storage: 'r2',
      kind: verified.kind,
      mime: verified.mime,
      sizeBytes: head.sizeBytes,
      originalName: intent.originalName,
    }, 201)
  }

  // Local filesystem mode verification
  const filePath = localFilePathForKey(intent.key)
  if (!filePath || !fs.existsSync(filePath)) return jsonError('Uploaded file not found', 404)
  const stat = fs.statSync(filePath)
  if (!stat.isFile() || stat.size <= 0) {
    try { fs.unlinkSync(filePath) } catch {}
    return jsonError('Uploaded file is empty', 400)
  }
  if (stat.size > intent.maxBytes) {
    try { fs.unlinkSync(filePath) } catch {}
    return jsonError(`Uploaded file exceeds limit (${Math.round(intent.maxBytes / 1024 / 1024)} MB)`, 413)
  }

  const sample = readLocalRange(filePath, 0, Math.min(stat.size - 1, 8191))
  const verified = intent.bucket === 'portfolio' || intent.bucket === 'versions'
    ? detectMediaSignature(sample)
    : detectGalaxyAttachment(sample, intent.originalName)

  if (!verified || verified.kind !== intent.expectedKind) {
    try { fs.unlinkSync(filePath) } catch {}
    return jsonError('Uploaded file content failed server signature verification', 415)
  }

  const filename = path.basename(filePath)
  const url = resolveStorageUrl(intent.bucket, `${intent.bucket}/${filename}`, 'local')
  if (intent.bucket === 'portfolio') {
    await audit(
      { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
      'PORTFOLIO_MEDIA_UPLOADED',
      'PortfolioItem',
      url,
      `Uploaded ${verified.kind} "${intent.originalName}" (${(stat.size / 1024 / 1024).toFixed(1)} MB) → ${url}`,
    )
  }

  return json({
    url,
    key: intent.key,
    bucket: intent.bucket,
    storage: 'local',
    kind: verified.kind,
    mime: verified.mime,
    sizeBytes: stat.size,
    originalName: intent.originalName,
  }, 201)
}
