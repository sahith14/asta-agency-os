/**
 * ─────────────────────────────────────────────────────────────────────────────
 * EMBEDS — normalize social video/site URLs into iframe-embeddable player URLs
 * ─────────────────────────────────────────────────────────────────────────────
 * Problem: social platforms (YouTube, Instagram, Vimeo) refuse direct framing
 * of their normal pages (X-Frame-Options), and their page URLs are not video
 * files so a <video> tag cannot play them either. But every one of them ships
 * an official embed player that IS designed to be framed:
 *   · YouTube watch / youtu.be / shorts / live → youtube.com/embed/<id>
 *   · Vimeo /123456789                       → player.vimeo.com/video/<id>
 *   · Instagram p / reel / reels / tv        → instagram.com/<type>/<code>/embed
 *
 * `toEmbed()` recognises such links (both bare and with tracking params) and
 * returns the embeddable player URL; `isEmbedUrl()` recognises URLs that are
 * already player URLs. Used on save (server) and render (client).
 */

export type EmbedProvider = 'youtube' | 'vimeo' | 'instagram'

export interface EmbedTarget {
  provider: EmbedProvider
  /** Official iframe-embeddable player URL for the same content. */
  embedUrl: string
}

const YOUTUBE_PATTERNS = [
  /youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]{6,})/i,
  /youtu\.be\/([\w-]{6,})/i,
  /youtube\.com\/shorts\/([\w-]{6,})/i,
  /youtube\.com\/embed\/([\w-]{6,})/i,
  /youtube\.com\/live\/([\w-]{6,})/i,
]
const VIMEO_PATTERN = /vimeo\.com\/(?:video\/)?(\d{6,})/i
const INSTAGRAM_PATTERN = /instagram\.com\/(p|reel|reels|tv)\/([\w-]+)/i

function extract(url: string, patterns: RegExp[]): string | null {
  for (const p of patterns) {
    const m = url.match(p)
    if (m?.[1]) return m[1]
  }
  return null
}

/** Recognise a social link and return its official embed player URL. */
export function toEmbed(url: string): EmbedTarget | null {
  if (!/^https?:\/\//i.test(url)) return null

  const yt = extract(url, YOUTUBE_PATTERNS)
  if (yt) return { provider: 'youtube', embedUrl: `https://www.youtube.com/embed/${yt}` }

  const vm = url.match(VIMEO_PATTERN)
  if (vm?.[1]) return { provider: 'vimeo', embedUrl: `https://player.vimeo.com/video/${vm[1]}` }

  const ig = url.match(INSTAGRAM_PATTERN)
  if (ig?.[1] && ig[2]) {
    const type = ig[1].toLowerCase() === 'reels' ? 'reel' : ig[1].toLowerCase()
    return { provider: 'instagram', embedUrl: `https://www.instagram.com/${type}/${ig[2]}/embed` }
  }
  return null
}

/** Is this URL already an official embed-player URL? */
export function isEmbedUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false
  return (
    /^https?:\/\/(www\.|m\.)?youtube\.com\/embed\//i.test(url) ||
    /^https?:\/\/(www\.)?youtube-nocookie\.com\/embed\//i.test(url) ||
    /^https?:\/\/player\.vimeo\.com\/video\//i.test(url) ||
    /^https?:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/[\w-]+\/embed/i.test(url)
  )
}

/**
 * These hosts are iframe-friendly by design — no network probe needed; a HEAD
 * request against them can be flaky and is never required to know the truth.
 */
export function isKnownEmbeddable(url: string): boolean {
  return isEmbedUrl(url)
}

/**
 * Normalise a *media* URL (the thing that plays in the WORK grid):
 * social video links become their embed player URL (rendered as an iframe);
 * local uploads and direct file URLs pass through untouched.
 */
export function normalizeMediaUrl(url: string): string {
  return toEmbed(url)?.embedUrl ?? url
}

/**
 * Normalise a *project* URL (the thing the SitePreviewModal frames):
 * a YouTube/Vimeo/Instagram link becomes the embeddable player URL so the
 * live in-site preview works exactly like a normal website; anything else
 * (a real website, a local path) passes through untouched.
 */
export function normalizeProjectUrl(url: string): string {
  return toEmbed(url)?.embedUrl ?? url
}
