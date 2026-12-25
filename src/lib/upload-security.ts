import type { NextRequest } from 'next/server'

/**
 * Determine whether the incoming request arrived over HTTPS (directly or via proxy),
 * or whether FORCE_SECURE_COOKIES=true is explicitly set.
 * Avoids breaking plain-HTTP local smoke builds while keeping production HTTPS Secure.
 */
export function isSecureRequest(req: NextRequest): boolean {
  if (process.env.FORCE_SECURE_COOKIES === 'true') return true
  const fwdProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
  if (fwdProto === 'https') return true
  return req.nextUrl.protocol === 'https:'
}

export type VerifiedMediaKind = {
  kind: 'image' | 'video'
  ext: 'jpg' | 'png' | 'webp' | 'gif' | 'mp4' | 'webm' | 'mov'
  mime: string
}

/**
 * Verify uploaded binary bytes against known file magic signatures instead of
 * trusting the client-supplied Content-Type header.
 */
export function detectMediaSignature(buf: Buffer): VerifiedMediaKind | null {
  if (buf.length < 12) return null

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { kind: 'image', ext: 'jpg', mime: 'image/jpeg' }
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { kind: 'image', ext: 'png', mime: 'image/png' }
  }

  // GIF: GIF87a or GIF89a
  const gifSig = buf.subarray(0, 6).toString('ascii')
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return { kind: 'image', ext: 'gif', mime: 'image/gif' }
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { kind: 'image', ext: 'webp', mime: 'image/webp' }
  }

  // WebM / Matroska: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { kind: 'video', ext: 'webm', mime: 'video/webm' }
  }

  // ISO BMFF (MP4 / MOV): offset 4..8 == 'ftyp'
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii')
    if (brand === 'qt  ') {
      return { kind: 'video', ext: 'mov', mime: 'video/quicktime' }
    }
    return { kind: 'video', ext: 'mp4', mime: 'video/mp4' }
  }

  // QuickTime fallback atoms ('moov' / 'wide' / 'mdat') without ftyp
  const qtAtom = buf.subarray(4, 8).toString('ascii')
  if (qtAtom === 'moov' || qtAtom === 'wide' || qtAtom === 'mdat') {
    return { kind: 'video', ext: 'mov', mime: 'video/quicktime' }
  }

  return null
}

/** Basic safe path segment check for serving runtime uploads. */
export function isSafeUploadSegment(seg: string): boolean {
  if (!seg || seg === '.' || seg === '..') return false
  return /^[a-zA-Z0-9._-]+$/.test(seg)
}
