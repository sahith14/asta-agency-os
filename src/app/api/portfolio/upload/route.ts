import { NextRequest } from 'next/server'
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { requireRole, audit, json, jsonError } from '@/lib/auth'
import { UPLOAD_DIR } from '@/lib/portfolio-schema'
import { detectMediaSignature } from '@/lib/upload-security'

/**
 * POST /api/portfolio/upload — real binary file upload for the public WORK
 * section. Accepts multipart/form-data with a single "file" field:
 *   · videos (mp4 / webm / mov) → looped inline on the public site
 *   · images (jpg / png / webp / gif) → card thumbnails
 * Files are written to public/uploads/portfolio/<uuid>.<ext> and referenced by
 * their public path, so they are served straight off the same origin.
 */

const MAX_VIDEO_BYTES = 64 * 1024 * 1024 // 64 MB — Instagram-style clips, not feature films
const MAX_IMAGE_BYTES = 8 * 1024 * 1024 // 8 MB

const EXT_BY_MIME: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'])
  if (error) return error

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return jsonError('Expected multipart/form-data with a "file" field', 400)
  }

  const file = form.get('file')
  if (!(file instanceof File)) return jsonError('No file provided', 400)

  if (file.size === 0) return jsonError('File is empty', 400)
  if (file.size > MAX_VIDEO_BYTES) {
    return jsonError(`File is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is ${MAX_VIDEO_BYTES / 1024 / 1024} MB`, 413)
  }

  const bytes = Buffer.from(await file.arrayBuffer())
  const detected = detectMediaSignature(bytes)
  if (!detected || !EXT_BY_MIME[detected.mime]) {
    return jsonError(
      `Unsupported or invalid file content — use MP4 / WebM / MOV video or JPG / PNG / WebP / GIF image`,
      415
    )
  }

  const isVideo = detected.kind === 'video'
  const ext = detected.ext
  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES
  if (file.size > maxBytes) {
    return jsonError(
      `File is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is ${maxBytes / 1024 / 1024} MB`,
      413
    )
  }

  const dir = path.join(process.cwd(), UPLOAD_DIR)
  fs.mkdirSync(dir, { recursive: true })

  const name = `${randomUUID()}.${ext}`
  fs.writeFileSync(path.join(dir, name), bytes)

  // Always serve via the runtime upload route so standalone builds & mounted volumes work.
  const url = `/api/uploads/portfolio/${name}`

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'PORTFOLIO_MEDIA_UPLOADED',
    'PortfolioItem',
    url,
    `Uploaded ${isVideo ? 'video' : 'image'} "${file.name}" (${(file.size / 1024 / 1024).toFixed(1)} MB) → ${url}`
  )

  return json({ url, kind: isVideo ? 'video' : 'image', sizeBytes: file.size, originalName: file.name }, 201)
}

export async function GET() {
  return jsonError('Method not allowed — POST multipart/form-data only', 405)
}
