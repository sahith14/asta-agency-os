import fs from 'fs'
import path from 'path'
import { isSafeUploadSegment } from '@/lib/upload-security'

const publicDir = path.join(process.cwd(), 'public')
const PUBLIC_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'])
const PUBLIC_MEDIA_EXTS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif',
  '.mp4', '.webm', '.mov',
])

function isBlockedHostname(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase()
  if (!h) return true
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true
  // Reject raw loopback, link-local, metadata, and RFC1918 IPv4 literals
  if (/^(0|10|127)\.\d+\.\d+\.\d+$/.test(h)) return true
  if (/^169\.254\.\d+\.\d+$/.test(h)) return true
  if (/^192\.168\.\d+\.\d+$/.test(h)) return true
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(h)) return true
  if (h === '::' || h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true
  return false
}

/**
 * Server-side check that a static file under `public/` exists on disk.
 * For dynamic `/api/uploads/portfolio/...` or R2/HTTPS URLs, use
 * `resolvePublicPortfolioMedia()` instead.
 */
export function publicFileExists(publicPath: string | null | undefined): boolean {
  if (!publicPath || !publicPath.startsWith('/') || publicPath.includes('..')) return false
  if (publicPath.startsWith('/api/')) return false
  try {
    return fs.statSync(path.join(publicDir, publicPath)).isFile()
  } catch {
    return false
  }
}

/**
 * Central resolver for public portfolio media URLs (homepage, /portfolio, cards).
 * - Never exposes private upload buckets (`/api/uploads/versions|galaxy|media/...`).
 * - Supports `/api/uploads/portfolio/<file>` (local disk or private R2 proxy)
 *   without wrongly probing `public/api/...` on disk.
 * - Verifies legacy static `/uploads/portfolio/<file>` and `/images/...` on disk.
 * - Accepts R2 public base URLs and validated external HTTPS URLs without
 *   making server-side network requests (SSRF-safe).
 */
export function resolvePublicPortfolioMedia(
  url: string | null | undefined,
  kind: 'image' | 'media' = 'image',
): string | null {
  const raw = url?.trim()
  if (!raw) return null
  if (raw.includes('..') || /[\r\n\0]/.test(raw)) return null

  const allowedExts = kind === 'image' ? PUBLIC_IMAGE_EXTS : PUBLIC_MEDIA_EXTS

  // 1. Runtime portfolio upload route (served from disk or R2 proxy)
  if (raw.startsWith('/api/uploads/portfolio/')) {
    const filename = raw.slice('/api/uploads/portfolio/'.length).split('?')[0]
    if (!filename || filename.includes('/') || !isSafeUploadSegment(filename)) return null
    const ext = path.extname(filename).toLowerCase()
    if (!allowedExts.has(ext)) return null
    return raw
  }

  // Never expose private buckets publicly
  if (
    raw.startsWith('/api/uploads/') ||
    raw.startsWith('/uploads/versions/') ||
    raw.startsWith('/uploads/galaxy/') ||
    raw.startsWith('/uploads/media/')
  ) {
    return null
  }

  // 2. Legacy static assets committed under public/ (e.g. /uploads/portfolio/papiliocafe.jpg)
  if (raw.startsWith('/')) {
    return publicFileExists(raw.split('?')[0]) ? raw : null
  }

  // 3. Configured Cloudflare R2 public base URL (strictly portfolio/* prefix)
  const r2Base = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '')
  if (r2Base && raw.startsWith(`${r2Base}/portfolio/`)) {
    const rel = raw.slice(`${r2Base}/portfolio/`.length).split('?')[0]
    if (rel && !rel.includes('/') && isSafeUploadSegment(rel) && allowedExts.has(path.extname(rel).toLowerCase())) {
      return raw
    }
    return null
  }

  // 4. Legitimate external HTTPS URL (no server fetch — client renders directly)
  if (/^https:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw)
      if (parsed.protocol !== 'https:') return null
      if (isBlockedHostname(parsed.hostname)) return null
      return raw
    } catch {
      return null
    }
  }

  return null
}

export function isPublicPortfolioMediaValid(
  url: string | null | undefined,
  kind: 'image' | 'media' = 'image',
): boolean {
  return resolvePublicPortfolioMedia(url, kind) !== null
}
