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
}

/**
 * Runtime upload server (works reliably under Next.js `output: "standalone"`
 * and persistent Docker volumes mounted outside the build artifact).
 * - `/api/uploads/portfolio/<file>`: public (displayed on public website)
 * - `/api/uploads/versions/<file>`: staff-authenticated only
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
  if (bucket !== 'portfolio' && bucket !== 'versions') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  if (bucket === 'versions') {
    const user = await getAuthUser(req)
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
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

  const data = fs.readFileSync(filePath)
  return new NextResponse(data, {
    status: 200,
    headers: {
      'Content-Type': mime,
      'Content-Length': String(data.length),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': bucket === 'portfolio' ? 'public, max-age=86400' : 'private, no-store',
    },
  })
}
