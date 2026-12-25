import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { db } from '@/lib/db'
import { hashShareToken, checkDownloadEligibility } from '@/lib/share-tokens'

const MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

/**
 * Token-authorised private media streamer for `/review/[token]`.
 * - Inline playback allowed for valid active/completed tokens.
 * - `?download=1` strictly gated behind paid invoice OR Founder override.
 * - Never exposes raw filesystem paths or serves other deliverables' files.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params
  if (!token || token.length < 24) return NextResponse.json({ error: 'Invalid link' }, { status: 404 })

  const share = await db.reviewShareToken.findUnique({ where: { tokenHash: hashShareToken(token) } })
  if (!share || share.revokedAt || ['REVOKED', 'SUPERSEDED', 'EXPIRED'].includes(share.status) || share.expiresAt < new Date()) {
    return NextResponse.json({ error: 'Review link unavailable' }, { status: 410 })
  }

  const version = await db.videoVersion.findUnique({
    where: { id: share.versionId },
    include: { deliverable: { select: { projectId: true, reference: true } } },
  })
  const ref = version?.previewReference ?? ''
  if (!version || !ref.startsWith('/uploads/versions/')) {
    return NextResponse.json({ error: 'Media not available via stream' }, { status: 404 })
  }

  const isDownload = new URL(req.url).searchParams.get('download') === '1'
  if (isDownload) {
    const elig = await checkDownloadEligibility(version.deliverable.projectId, share)
    if (!elig.allowed) {
      return NextResponse.json({ error: elig.reason }, { status: 403 })
    }
  }

  const baseDir = path.resolve(process.cwd(), 'public', 'uploads', 'versions')
  const fileName = ref.replace('/uploads/versions/', '')
  const filePath = path.resolve(baseDir, fileName)
  if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
    return NextResponse.json({ error: 'Media file not found' }, { status: 404 })
  }

  const ext = path.extname(filePath).toLowerCase()
  const mime = MIME[ext] ?? 'application/octet-stream'
  const stat = fs.statSync(filePath)
  const fileSize = stat.size
  const baseHeaders: Record<string, string> = {
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'Accept-Ranges': 'bytes',
  }
  if (isDownload) {
    const buf = fs.readFileSync(filePath)
    return new NextResponse(buf, {
      status: 200,
      headers: {
        ...baseHeaders,
        'Content-Length': String(fileSize),
        'Content-Disposition': `attachment; filename="${version.deliverable.reference}-v${version.versionNumber}${ext}"`,
      },
    })
  }

  // Support HTTP Range requests for smooth HTML5 video seeking
  const range = req.headers.get('range')
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
    if (!match) {
      return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${fileSize}` } })
    }
    const start = match[1] ? Number(match[1]) : 0
    const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= fileSize) {
      return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${fileSize}` } })
    }
    const chunkSize = end - start + 1
    const fd = fs.openSync(filePath, 'r')
    const chunk = Buffer.alloc(chunkSize)
    try {
      fs.readSync(fd, chunk, 0, chunkSize, start)
    } finally {
      fs.closeSync(fd)
    }
    return new NextResponse(chunk, {
      status: 206,
      headers: {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Content-Length': String(chunkSize),
        'Content-Disposition': 'inline',
      },
    })
  }

  const buf = fs.readFileSync(filePath)
  return new NextResponse(buf, {
    status: 200,
    headers: {
      ...baseHeaders,
      'Content-Length': String(fileSize),
      'Content-Disposition': 'inline',
    },
  })
}
