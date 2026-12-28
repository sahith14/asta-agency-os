import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { Readable } from 'stream'
import { getAuthUser } from '@/lib/auth'
import { getR2Config, r2FetchObject } from '@/lib/storage'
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

type RangeResult =
  | { kind: 'valid'; start: number; end: number }
  | { kind: 'invalid' }

function parseByteRange(rangeHeader: string, fileSize: number): RangeResult {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
  if (!match) return { kind: 'invalid' }
  const [, rawStart, rawEnd] = match
  if (!rawStart && !rawEnd) return { kind: 'invalid' }
  if (fileSize <= 0) return { kind: 'invalid' }

  if (!rawStart) {
    // Suffix range: bytes=-N (last N bytes)
    const suffixLen = Number.parseInt(rawEnd, 10)
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) return { kind: 'invalid' }
    const start = Math.max(0, fileSize - suffixLen)
    return { kind: 'valid', start, end: fileSize - 1 }
  }

  const start = Number.parseInt(rawStart, 10)
  const end = rawEnd ? Math.min(Number.parseInt(rawEnd, 10), fileSize - 1) : fileSize - 1
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= fileSize) {
    return { kind: 'invalid' }
  }
  return { kind: 'valid', start, end }
}

async function resolveUpload(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params
  if (!segments || segments.length < 2 || segments.length > 3) {
    return { error: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  }
  if (!segments.every(isSafeUploadSegment)) {
    return { error: NextResponse.json({ error: 'Invalid path' }, { status: 400 }) }
  }

  const bucket = segments[0]
  if (bucket !== 'portfolio' && bucket !== 'versions' && bucket !== 'galaxy' && bucket !== 'media') {
    return { error: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  }

  if (bucket === 'versions' || bucket === 'galaxy' || bucket === 'media') {
    const user = await getAuthUser(req)
    if (!user) return { error: NextResponse.json({ error: 'Authentication required' }, { status: 401 }) }
    if (user.userType !== 'EMPLOYEE') {
      return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
    }
  }

  const baseDir = path.resolve(process.cwd(), 'public', 'uploads', bucket)
  const candidatePath = path.resolve(baseDir, ...segments.slice(1))
  if (!candidatePath.startsWith(baseDir + path.sep)) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }

  if (!fs.existsSync(candidatePath)) {
    // Fallback to private/managed Cloudflare R2 object storage when configured.
    const r2 = getR2Config()
    if (r2) {
      const relParts = segments.slice(1)
      const ext = path.extname(relParts[relParts.length - 1] ?? '').toLowerCase()
      const mime = MIME_BY_EXT[ext]
      if (!mime) {
        return { error: NextResponse.json({ error: 'Unsupported file type' }, { status: 415 }) }
      }
      return {
        source: 'r2' as const,
        r2,
        key: `${bucket}/${relParts.join('/')}`,
        bucket,
        ext,
        mime,
        filename: relParts[relParts.length - 1] ?? 'file',
      }
    }
    return { error: NextResponse.json({ error: 'File not found' }, { status: 404 }) }
  }

  // Prevent symlink escape outside the allowed bucket directory.
  const realBase = fs.realpathSync(baseDir)
  const realFile = fs.realpathSync(candidatePath)
  if (!realFile.startsWith(realBase + path.sep)) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }

  const stat = fs.statSync(realFile)
  if (!stat.isFile()) {
    return { error: NextResponse.json({ error: 'File not found' }, { status: 404 }) }
  }

  const ext = path.extname(realFile).toLowerCase()
  const mime = MIME_BY_EXT[ext]
  if (!mime) {
    return { error: NextResponse.json({ error: 'Unsupported file type' }, { status: 415 }) }
  }

  return { source: 'local' as const, bucket, filePath: realFile, fileSize: stat.size, ext, mime }
}

function buildR2ProxyHeaders(
  upstream: Response,
  bucket: string,
  ext: string,
  mime: string,
  filename: string,
  isMedia: boolean,
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': mime,
    'Accept-Ranges': isMedia ? 'bytes' : 'none',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': bucket === 'portfolio' ? 'public, max-age=86400' : 'private, no-store',
  }
  const len = upstream.headers.get('content-length')
  if (len) headers['Content-Length'] = len
  const range = upstream.headers.get('content-range')
  if (range) headers['Content-Range'] = range
  if (bucket === 'galaxy' && !INLINE_EXTS.has(ext)) {
    headers['Content-Disposition'] = `attachment; filename="${filename.replace(/[\r\n"]/g, '_')}"`
  }
  return headers
}

const MAX_RANGE_CHUNK = 4 * 1024 * 1024 // 4 MB max per 206 chunk keeps RAM bounded while emitting Content-Length

/**
 * Runtime upload server (works reliably under Next.js `output: "standalone"`
 * and mounted persistent volumes).
 * - `/api/uploads/portfolio/<file>`: public (displayed on public website)
 * - `/api/uploads/versions/<file>`: staff-authenticated only
 * - `/api/uploads/galaxy/<file>`: staff-authenticated only (with Range support)
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const resolved = await resolveUpload(req, ctx)
  if ('error' in resolved) return resolved.error

  const isMedia = resolved.mime.startsWith('video/') || resolved.mime.startsWith('audio/')

  if (resolved.source === 'r2') {
    const rangeHeader = isMedia ? req.headers.get('range') : null
    let upstream: Response
    try {
      upstream = await r2FetchObject(resolved.r2, resolved.key, 'GET', rangeHeader)
    } catch {
      return NextResponse.json({ error: 'Storage temporarily unavailable' }, { status: 502 })
    }
    if (upstream.status === 404) return NextResponse.json({ error: 'File not found' }, { status: 404 })
    if (upstream.status === 416) {
      return new NextResponse(null, {
        status: 416,
        headers: {
          'Content-Range': upstream.headers.get('content-range') ?? 'bytes */*',
          'Accept-Ranges': 'bytes',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    }
    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json({ error: 'Failed to retrieve file' }, { status: 502 })
    }
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: buildR2ProxyHeaders(upstream, resolved.bucket, resolved.ext, resolved.mime, resolved.filename, isMedia),
    })
  }

  const { bucket, filePath, fileSize, ext, mime } = resolved
  const cacheControl = bucket === 'portfolio' ? 'public, max-age=86400' : 'private, no-store'
  const disposition = bucket === 'galaxy' && !INLINE_EXTS.has(ext)
    ? `attachment; filename="${path.basename(filePath)}"`
    : undefined

  // Support byte-range streaming for video/audio playback & seeking
  const rangeHeader = req.headers.get('range')
  if (rangeHeader && isMedia) {
    const parsed = parseByteRange(rangeHeader, fileSize)
    if (parsed.kind === 'invalid') {
      return new NextResponse(null, {
        status: 416,
        headers: {
          'Content-Range': `bytes */${fileSize}`,
          'Accept-Ranges': 'bytes',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    }

    const start = parsed.start
    const end = Math.min(parsed.end, start + MAX_RANGE_CHUNK - 1, fileSize - 1)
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
        'Cache-Control': cacheControl,
      },
    })
  }

  const nodeStream = fs.createReadStream(filePath)
  const webStream = Readable.toWeb(nodeStream) as unknown as ReadableStream<Uint8Array>
  const headers: Record<string, string> = {
    'Content-Type': mime,
    'Content-Length': String(fileSize),
    'Accept-Ranges': isMedia ? 'bytes' : 'none',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': cacheControl,
  }
  if (disposition) headers['Content-Disposition'] = disposition

  return new NextResponse(webStream, { status: 200, headers })
}

export async function HEAD(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const resolved = await resolveUpload(req, ctx)
  if ('error' in resolved) return resolved.error

  const isMedia = resolved.mime.startsWith('video/') || resolved.mime.startsWith('audio/')
  if (resolved.source === 'r2') {
    let upstream: Response
    try {
      upstream = await r2FetchObject(resolved.r2, resolved.key, 'HEAD')
    } catch {
      return new Response(null, { status: 502 })
    }
    if (upstream.status === 404) return new Response(null, { status: 404 })
    if (!upstream.ok) return new Response(null, { status: 502 })
    return new Response(null, {
      status: 200,
      headers: buildR2ProxyHeaders(upstream, resolved.bucket, resolved.ext, resolved.mime, resolved.filename, isMedia),
    })
  }

  const { bucket, fileSize, mime } = resolved
  return new Response(null, {
    status: 200,
    headers: {
      'Content-Type': mime,
      'Content-Length': String(fileSize),
      'Accept-Ranges': isMedia ? 'bytes' : 'none',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': bucket === 'portfolio' ? 'public, max-age=86400' : 'private, no-store',
    },
  })
}
