import { z } from 'zod'
import { isKnownEmbeddable } from '@/lib/embeds'

/** Shared validation for portfolio item payloads (used by both portfolio routes). */
export const CATEGORIES = ['WEBSITE', 'RESTAURANT_VIDEO', 'REAL_ESTATE_VIDEO', 'PRODUCT_PHOTO', 'BRAND_VIDEO', 'OTHER'] as const

const urlish = z.string().trim().max(300).refine(
  v => v === '' || v.startsWith('/') || /^https?:\/\//i.test(v),
  'Must be a URL or a path starting with /'
).optional()

/** Uploads land under public/uploads/portfolio and are referenced by path. */
export const UPLOAD_DIR = 'public/uploads/portfolio'

export const portfolioSchema = z.object({
  title: z.string().trim().min(2).max(120),
  category: z.enum(CATEGORIES),
  division: z.enum(['WEB', 'VIDEO']).default('WEB'),
  summary: z.string().trim().min(10).max(300),
  description: z.string().max(4000).optional(),
  thumbnailUrl: urlish,
  mediaUrl: urlish,
  projectUrl: urlish,
  /** Whether the projectUrl may be live-previewed in an iframe on our site. */
  embeddable: z.boolean().default(true),
  featured: z.boolean().default(false),
  published: z.boolean().default(false),
  isDemo: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(9999).default(0),
})

/**
 * PATCH schema — every field optional AND free of defaults.
 * ⚠ Zod 4 gotcha: `.partial()` on a schema whose fields carry `.default()`
 * still fires those defaults on missing keys — a `{ published: true }` toggle
 * would silently rewrite sortOrder → 0 and flip other defaulted fields back.
 * Explicit `.optional()` (no defaults) keeps a patch a true patch.
 */
const nullableUrlish = z.string().trim().max(300).refine(
  v => v === '' || v.startsWith('/') || /^https?:\/\//i.test(v),
  'Must be a URL or a path starting with /'
).nullable().optional()

export const portfolioUpdateSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  category: z.enum(CATEGORIES).optional(),
  division: z.enum(['WEB', 'VIDEO']).optional(),
  summary: z.string().trim().min(10).max(300).optional(),
  description: z.string().max(4000).nullable().optional(),
  thumbnailUrl: nullableUrlish,
  mediaUrl: nullableUrlish,
  projectUrl: nullableUrlish,
  embeddable: z.boolean().optional(),
  featured: z.boolean().optional(),
  published: z.boolean().optional(),
  isDemo: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
})

/**
 * Probe a project URL for iframe-blocking response headers, so the WORK
 * preview knows whether a live embed will work or a screenshot + external
 * link must be shown instead. Best-effort: network failure => assume true.
 * Official embed players (youtube.com/embed, player.vimeo, instagram /embed)
 * are iframe-friendly by design and skip the network probe entirely.
 */
import dns from 'dns/promises'
import net from 'net'

function isPrivateOrBlockedIp(ip: string): boolean {
  const normalized = ip.toLowerCase()
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number)
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true
    if (parts[0] === 169 && parts[1] === 254) return true
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
    if (parts[0] === 192 && parts[1] === 168) return true
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true
    if (parts[0] >= 224) return true
    return false
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true
    if (normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80:')) return true
    if (normalized.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(normalized.slice(7))
    }
    return false
  }
  return true
}

export async function probeEmbeddable(url: string): Promise<boolean> {
  if (!/^https?:\/\//i.test(url)) return false
  if (isKnownEmbeddable(url)) return true
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase()
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false
    if (net.isIP(host)) {
      if (isPrivateOrBlockedIp(host)) return false
    } else {
      const addrs = await dns.lookup(host, { all: true })
      if (addrs.length === 0 || addrs.some(a => isPrivateOrBlockedIp(a.address))) return false
    }
    const res = await fetch(parsed.toString(), { method: 'HEAD', signal: AbortSignal.timeout(5000), redirect: 'manual' })
    if (res.status >= 300 && res.status < 400) return false
    const xfo = (res.headers.get('x-frame-options') ?? '').toUpperCase()
    if (xfo.includes('DENY')) return false
    if (xfo.includes('SAMEORIGIN')) return false // we are never the same origin as the client site
    const csp = (res.headers.get('content-security-policy') ?? '').toLowerCase()
    const m = csp.match(/frame-ancestors\s+([^;]+)/)
    if (m && !/\bself\b|\*/.test(m[1])) return false
    return true
  } catch {
    return false // fail closed on blocked/unreachable targets
  }
}
