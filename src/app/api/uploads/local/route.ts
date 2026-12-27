import { NextRequest } from 'next/server'
import fs from 'fs'
import path from 'path'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { localFilePathForKey, verifyUploadIntent } from '@/lib/storage'
import { detectGalaxyAttachment, detectMediaSignature } from '@/lib/upload-security'

/**
 * POST /api/uploads/local — local-development upload sink used automatically
 * when Cloudflare R2 env vars are not configured. Requires a valid signed
 * `uploadToken` issued by `/api/uploads/presign` belonging to the same user.
 */
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return jsonError('Expected multipart/form-data with "file" and "uploadToken"', 400)
  }

  const rawToken = String(form.get('uploadToken') ?? '').trim()
  const intent = verifyUploadIntent(rawToken)
  if (!intent || intent.storage !== 'local') {
    return jsonError('Upload token is invalid or expired', 400)
  }
  if (intent.userId !== user.userId) {
    return jsonError('Upload token does not belong to this user', 403)
  }

  const file = form.get('file')
  if (!(file instanceof File)) return jsonError('No file provided', 400)
  if (file.size <= 0) return jsonError('File is empty', 400)
  if (file.size > intent.maxBytes) {
    return jsonError(`File exceeds limit (${Math.round(intent.maxBytes / 1024 / 1024)} MB)`, 413)
  }

  const bytes = Buffer.from(await file.arrayBuffer())
  const verified = intent.bucket === 'portfolio' || intent.bucket === 'versions'
    ? detectMediaSignature(bytes)
    : detectGalaxyAttachment(bytes, intent.originalName)

  if (!verified || verified.kind !== intent.expectedKind) {
    return jsonError('File content failed server signature verification', 415)
  }

  const filePath = localFilePathForKey(intent.key)
  if (!filePath) return jsonError('Invalid target storage path', 400)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, bytes)

  return json({ ok: true, key: intent.key, sizeBytes: bytes.length }, 201)
}
