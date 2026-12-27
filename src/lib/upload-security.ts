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

export type VerifiedGalaxyFile = {
  kind: 'image' | 'video' | 'audio' | 'document' | 'archive'
  ext:
    | 'jpg' | 'png' | 'webp' | 'gif'
    | 'mp4' | 'webm' | 'mov'
    | 'mp3' | 'wav' | 'ogg' | 'm4a'
    | 'pdf' | 'txt' | 'csv' | 'md'
    | 'docx' | 'xlsx' | 'pptx' | 'zip'
  mime: string
  maxBytes: number
}

const MB = 1024 * 1024

/**
 * Strict magic-byte + extension validation for ASTA's Galaxy chat uploads.
 * Blocks HTML, SVG, JS, executables, and spoofed Content-Types.
 */
export function detectGalaxyAttachment(buf: Buffer, originalName: string): VerifiedGalaxyFile | null {
  if (buf.length === 0) return null

  // 1. Reuse existing strict image/video magic-byte detection
  const media = detectMediaSignature(buf)
  if (media) {
    return {
      kind: media.kind,
      ext: media.ext,
      mime: media.mime,
      maxBytes: media.kind === 'video' ? 64 * MB : 12 * MB,
    }
  }

  const lowerExt = originalName.includes('.')
    ? originalName.slice(originalName.lastIndexOf('.')).toLowerCase()
    : ''

  // 2. PDF: %PDF-
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { kind: 'document', ext: 'pdf', mime: 'application/pdf', maxBytes: 25 * MB }
  }

  // 3. Audio: MP3, WAV, OGG, M4A
  if (buf.length >= 3 && buf.subarray(0, 3).toString('ascii') === 'ID3') {
    return { kind: 'audio', ext: 'mp3', mime: 'audio/mpeg', maxBytes: 25 * MB }
  }
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && (buf[1] & 0x18) !== 0x08) {
    return { kind: 'audio', ext: 'mp3', mime: 'audio/mpeg', maxBytes: 25 * MB }
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return { kind: 'audio', ext: 'wav', mime: 'audio/wav', maxBytes: 25 * MB }
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'OggS') {
    return { kind: 'audio', ext: 'ogg', mime: 'audio/ogg', maxBytes: 25 * MB }
  }
  if (
    buf.length >= 12 &&
    buf.subarray(4, 8).toString('ascii') === 'ftyp' &&
    buf.subarray(8, 12).toString('ascii').trim().toLowerCase().startsWith('m4a')
  ) {
    return { kind: 'audio', ext: 'm4a', mime: 'audio/mp4', maxBytes: 25 * MB }
  }

  // 4. ZIP / Office OpenXML containers: PK\x03\x04
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    if (lowerExt === '.docx') {
      return {
        kind: 'document',
        ext: 'docx',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        maxBytes: 25 * MB,
      }
    }
    if (lowerExt === '.xlsx') {
      return {
        kind: 'document',
        ext: 'xlsx',
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        maxBytes: 25 * MB,
      }
    }
    if (lowerExt === '.pptx') {
      return {
        kind: 'document',
        ext: 'pptx',
        mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        maxBytes: 25 * MB,
      }
    }
    if (lowerExt === '.zip') {
      return { kind: 'archive', ext: 'zip', mime: 'application/zip', maxBytes: 32 * MB }
    }
    return null
  }

  // 5. Plain text formats (.txt, .csv, .md) — verify no NUL bytes (binary)
  if (lowerExt === '.txt' || lowerExt === '.csv' || lowerExt === '.md') {
    const sample = buf.subarray(0, Math.min(buf.length, 8192))
    if (sample.includes(0)) return null
    const map = {
      '.txt': { ext: 'txt' as const, mime: 'text/plain; charset=utf-8' },
      '.csv': { ext: 'csv' as const, mime: 'text/csv; charset=utf-8' },
      '.md': { ext: 'md' as const, mime: 'text/markdown; charset=utf-8' },
    }
    const chosen = map[lowerExt]
    return { kind: 'document', ext: chosen.ext, mime: chosen.mime, maxBytes: 5 * MB }
  }

  return null
}

/** Strip path separators and control chars from display filenames. */
export function sanitizeDisplayFilename(name: string, maxLen = 140): string {
  const base = name.split(/[/\\]/).pop() ?? 'attachment'
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>]/g, '').trim()
  return (cleaned || 'attachment').slice(0, maxLen)
}
