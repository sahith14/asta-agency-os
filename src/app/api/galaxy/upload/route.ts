import { NextRequest } from 'next/server'
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { rateLimitAll } from '@/lib/rate-limit'
import { canAccessChannel } from '@/lib/galaxy'
import { detectGalaxyAttachment, sanitizeDisplayFilename } from '@/lib/upload-security'

const MAX_HARD_BYTES = 64 * 1024 * 1024 // 64 MB ceiling (videos)
const GALAXY_UPLOAD_DIR = path.join('public', 'uploads', 'galaxy')

/**
 * POST /api/galaxy/upload — authenticated staff binary upload for ASTA's Galaxy
 * channels and DMs. Validates content with magic bytes (never trusting client
 * Content-Type headers) and serves files back exclusively via the authenticated
 * `/api/uploads/galaxy/<uuid>.<ext>` route.
 */
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  const rl = rateLimitAll(`galaxy-upload:${user.userId}`, [{ limit: 25, windowMs: 60_000 }])
  if (!rl.ok) return jsonError('Too many uploads — please wait a moment', 429)

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return jsonError('Expected multipart/form-data with a "file" field', 400)
  }

  const channelId = String(form.get('channelId') ?? '').trim()
  if (channelId) {
    const access = await canAccessChannel(channelId, user.userId, user.roles)
    if (!access.ok) return jsonError('Channel not found or access denied', 403)
  }

  const file = form.get('file')
  if (!(file instanceof File)) return jsonError('No file provided', 400)
  if (file.size === 0) return jsonError('File is empty', 400)
  if (file.size > MAX_HARD_BYTES) {
    return jsonError(`File is ${(file.size / 1024 / 1024).toFixed(1)} MB — max is 64 MB`, 413)
  }

  const safeName = sanitizeDisplayFilename(file.name)
  const bytes = Buffer.from(await file.arrayBuffer())
  const detected = detectGalaxyAttachment(bytes, safeName)
  if (!detected) {
    return jsonError(
      'Unsupported file type. Allowed: images, video (MP4/WebM/MOV), audio (MP3/WAV/OGG/M4A), PDF, Office docs, TXT/CSV/MD, ZIP.',
      415,
    )
  }

  if (file.size > detected.maxBytes) {
    return jsonError(
      `File is ${(file.size / 1024 / 1024).toFixed(1)} MB — limit for ${detected.kind} is ${Math.round(detected.maxBytes / 1024 / 1024)} MB`,
      413,
    )
  }

  const dir = path.join(process.cwd(), GALAXY_UPLOAD_DIR)
  fs.mkdirSync(dir, { recursive: true })

  const storedName = `${randomUUID()}.${detected.ext}`
  fs.writeFileSync(path.join(dir, storedName), bytes)

  const url = `/api/uploads/galaxy/${storedName}`
  return json(
    {
      url,
      kind: detected.kind,
      mime: detected.mime,
      sizeBytes: file.size,
      originalName: safeName,
    },
    201,
  )
}
