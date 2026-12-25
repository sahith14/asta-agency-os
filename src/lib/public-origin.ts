import type { NextRequest } from 'next/server'

/**
 * Resolve the public origin of this deployment from a request, behind the
 * gateway/proxy: X-Forwarded-Proto + Host headers (set by the reverse proxy),
 * with an explicit APP_PUBLIC_URL override and the request origin as fallback.
 * Used for OAuth redirect URIs and invitation links that must point at the
 * site as the visitor sees it — never at an internal localhost address.
 */
export function publicOrigin(req: NextRequest): string {
  const override = process.env.APP_PUBLIC_URL
  if (override) return override.replace(/\/$/, '')

  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  const proto = req.headers.get('x-forwarded-proto') ?? (host?.includes('localhost') ? 'http' : 'https')
  if (host) return `${proto}://${host}`

  return req.nextUrl.origin
}
