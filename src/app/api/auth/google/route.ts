import { NextRequest, NextResponse } from 'next/server'
import { generateToken } from '@/lib/auth'
import { buildGoogleAuthUrl, googleConfigured, googleRedirectUri, GOOGLE_STATE_COOKIE, GOOGLE_STATE_TTL_MS } from '@/lib/google-auth'
import { publicOrigin } from '@/lib/public-origin'
import { isSecureRequest } from '@/lib/upload-security'

/**
 * GET /api/auth/google            — start the Google OAuth flow (browser navigation).
 * GET /api/auth/google?status=1   — lightweight { configured } probe for the login page.
 */
export async function GET(req: NextRequest) {
  // Status probe — the login page asks whether Google is configured before
  // deciding how to present the button. Public by design (no secrets leaked).
  if (req.nextUrl.searchParams.get('status')) {
    return NextResponse.json({ configured: googleConfigured() })
  }

  if (!googleConfigured()) {
    return NextResponse.redirect(new URL('/login?google=not_configured', publicOrigin(req)))
  }

  const state = generateToken()
  const authUrl = buildGoogleAuthUrl(
    process.env.GOOGLE_CLIENT_ID as string,
    googleRedirectUri(req),
    state
  )
  const res = NextResponse.redirect(authUrl)
  res.cookies.set(GOOGLE_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
    maxAge: GOOGLE_STATE_TTL_MS / 1000,
  })
  return res
}
