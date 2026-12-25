import type { NextRequest } from 'next/server'
import { publicOrigin } from '@/lib/public-origin'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * GOOGLE SIGN-IN — hand-rolled OAuth 2.0 on the existing session system
 * ─────────────────────────────────────────────────────────────────────────────
 * Activated by two environment variables:
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET  — from Google Cloud Console →
 *   "APIs & Services → Credentials → OAuth Client ID (Web application)" with
 *   Authorized Redirect URI  <this site's public origin>/api/auth/google/callback
 * Without them the login page shows an honest "not configured" note instead
 * of a dead button. Only emails that already exist as staff or client portal
 * accounts may sign in — Google never auto-creates accounts.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const GOOGLE_STATE_COOKIE = 'agencyos_google_state'
export const GOOGLE_STATE_TTL_MS = 10 * 60 * 1000

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
}

export function googleRedirectUri(req: NextRequest): string {
  let origin = publicOrigin(req)
  // Google only accepts HTTPS redirect URIs — plain http is allowed for
  // localhost/127.0.0.1 only. Behind a gateway that forwards the site as
  // http://, the raw request origin would produce an unregisterable http
  // redirect URI (Error 400: redirect_uri_mismatch), so upgrade non-loopback
  // origins to https. The https origin of the same host is what gets
  // registered in Google Cloud Console → Authorized Redirect URIs.
  const isLoopback = /(^|\/\/)(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)
  if (!isLoopback && origin.startsWith('http://')) {
    origin = origin.replace('http://', 'https://')
  }
  return `${origin}/api/auth/google/callback`
}

export function buildGoogleAuthUrl(clientId: string, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
    access_type: 'online',
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}

export interface GoogleProfile {
  email: string
  emailVerified: boolean
  name: string
  picture?: string
}

/** Exchange the OAuth code for tokens and load the Google profile. */
export async function exchangeGoogleCode(code: string, redirectUri: string): Promise<GoogleProfile> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID as string,
      client_secret: process.env.GOOGLE_CLIENT_SECRET as string,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!tokenRes.ok) throw new Error('Google rejected the sign-in code')
  const tokens = (await tokenRes.json()) as { access_token?: string }
  if (!tokens.access_token) throw new Error('Google did not return an access token')

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
    signal: AbortSignal.timeout(10000),
  })
  if (!profileRes.ok) throw new Error('Could not load the Google profile')
  const p = (await profileRes.json()) as {
    email?: string
    email_verified?: boolean
    name?: string
    picture?: string
  }
  if (!p.email) throw new Error('Google account has no email address')
  return {
    email: p.email.toLowerCase(),
    emailVerified: p.email_verified !== false,
    name: p.name ?? p.email,
    picture: p.picture,
  }
}
