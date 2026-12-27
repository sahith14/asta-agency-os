import { NextRequest, NextResponse } from 'next/server'
import { SESSION_COOKIE, destroySession, getSessionTokens } from '@/lib/auth'
import { isSecureRequest } from '@/lib/upload-security'

export async function POST(req: NextRequest) {
  // Destroy both the HttpOnly cookie session and any distinct Bearer session if sent.
  for (const token of getSessionTokens(req)) {
    await destroySession(token)
  }
  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
    maxAge: 0,
  })
  return res
}
