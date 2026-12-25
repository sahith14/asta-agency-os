import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { SESSION_COOKIE, createSession, audit } from '@/lib/auth'
import { exchangeGoogleCode, googleConfigured, googleRedirectUri, GOOGLE_STATE_COOKIE } from '@/lib/google-auth'
import { publicOrigin } from '@/lib/public-origin'
import { isSecureRequest } from '@/lib/upload-security'

/**
 * GET /api/auth/google/callback — OAuth return point.
 * Verifies the state cookie, exchanges the code, and signs the Google email in
 * ONLY if it belongs to an existing active staff account.
 * Google never auto-creates accounts (security: the admin decides who has access).
 */
export async function GET(req: NextRequest) {
  const origin = publicOrigin(req)
  const secure = isSecureRequest(req)
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?google=${reason}`, origin))

  if (!googleConfigured()) return fail('not_configured')

  const code = req.nextUrl.searchParams.get('code')
  const state = req.nextUrl.searchParams.get('state')
  const expectedState = req.cookies.get(GOOGLE_STATE_COOKIE)?.value
  if (!code || !state || !expectedState || state !== expectedState) {
    return fail('error')
  }

  // burn the state cookie regardless of outcome
  const clearState = (res: NextResponse) => {
    res.cookies.set(GOOGLE_STATE_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 0 })
    return res
  }

  let profile
  try {
    profile = await exchangeGoogleCode(code, googleRedirectUri(req))
  } catch {
    return clearState(fail('error'))
  }
  if (!profile.emailVerified) return clearState(fail('unverified'))

  const email = profile.email

  // 1 — staff account?
  const employee = await db.employee.findUnique({ where: { email } })
  if (employee) {
    if (!employee.isActive) return clearState(fail('disabled'))
    const token = await createSession('EMPLOYEE', employee.id)
    await audit(
      { userType: 'EMPLOYEE', userId: employee.id, name: employee.name },
      'AUTH_LOGIN_GOOGLE', 'Employee', employee.id,
      `Signed in with Google (${email})`
    )
    const dest = employee.mustChangePassword ? '/change-password' : '/app'
    const res = NextResponse.redirect(new URL(dest, origin))
    res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 60 * 60 * 24 * 7 })
    return clearState(res)
  }

  // 2 — unknown email → no auto-creation, honest message
  return clearState(fail('no_account'))
}
