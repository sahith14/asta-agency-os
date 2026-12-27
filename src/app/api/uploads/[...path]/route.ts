import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getAuthUser } from '@/lib/auth'
import { isSafeUploadSegment } from '@/lib/upload-security'

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

const INLINE_EXTS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif',
  '.mp4', '.webm', '.mov',
  '.mp3', '.wav', '.ogg', '.m4a',
])

/**
 * Runtime upload server (works reliably under Next.js `output: "standalone"`
 * and persistent Docker volumes mounted outside the build artifact).
 * - `/api/uploads/portfolio/<file>`: public (displayed on public website)
 * - `/api/uploads/versions/<file>`: staff-authenticated only
 * - `/api/uploads/galaxy/<file>`: staff-authenticated only (with Range support)
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params
  if (!segments || segments.length < 2 || segments.length > 3) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  if (!segments.every(isSafeUploadSegment)) {
    return NextResponse.json({ error: 'Invalid path' }, { status: 400 })
  }

  const bucket = segments[0]
  if (bucket !== 'portfolio' && bucket !== 'versions' && bucket !== 'galaxy') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  if (bucket === 'versions' || bucket === 'galaxy') {
    const user = await getAuthUser(req)
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    if (bucket === 'galaxy' && user.userType !== 'EMPLOYEE') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  }

  const baseDir = path.resolve(process.cwd(), 'public', 'uploads', bucket)
  const filePath = path.resolve(baseDir, ...segments.slice(1))
  if (!filePath.startsWith(baseDir + path.sep)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 })
  }

  const ext = path.extname(filePath).toLowerCase()
  const mime = MIME_BY_EXT[ext]
  if (!mime) {
    return NextResponse.json({ error: 'Unsupported file type' }, { status: 415 })
  }

  const stat = fs.statSync(filePath)
  const fileSize = stat.size
  const disposition = bucket === 'galaxy' && !INLINE_EXTS.has(ext)
    ? `attachment; filename="${path.basename(filePath)}"`
    : undefined

  // Support byte-range streaming for video/audio playback
  const rangeHeader = req.headers.get('range')
  if (rangeHeader && (mime.startsWith('video/') || mime.startsWith('audio/'))) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0
      const end = match[2] ? Math.min(Number.parseInt(match[2], 10), fileSize - 1) : fileSize - 1
      if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end && start < fileSize) {
        const chunkLen = end - start + 1
        const buf = Buffer.allocUnsafe(chunkLen)
        const fd = fs.openSync(filePath, 'r')
        try {
          fs.readSync(fd, buf, 0, chunkLen, start)
        } finally {
          fs.closeSync(fd)
        }
        return new NextResponse(buf, {
          status: 206,
          headers: {
            'Content-Type': mime,
            'Content-Length': String(chunkLen),
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': bucket === 'portfolio' ? 'public, max-age=86400' : 'private, no-store',
          },
        })
      }
    }
  }

  const data = fs.readFileSync(filePath)
  const headers: Record<string, string> = {
    'Content-Type': mime,
    'Content-Length': String(data.length),
    'Accept-Ranges': mime.startsWith('video/') || mime.startsWith('audio/') ? 'bytes' : 'none',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': bucket === 'portfolio' ? 'public, max-age=86400' : 'private, no-store',
  }
  if (disposition) headers['Content-Disposition'] = disposition

  return new NextResponse(data, { status: 200, headers })
}
