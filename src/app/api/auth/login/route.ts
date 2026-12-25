import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { z } from 'zod'
import { db } from '@/lib/db'
import { SESSION_COOKIE, createSession, verifyPassword, hashPassword, audit, jsonError } from '@/lib/auth'
import { rateLimitAll } from '@/lib/rate-limit'
import { isSecureRequest } from '@/lib/upload-security'

const schema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
})

// Precomputed dummy scrypt hash so missing/inactive accounts take comparable time
const DUMMY_PASSWORD_HASH = hashPassword('invalid-placeholder-never-matches-0000')

function loginIpKey(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  return `login-ip:${createHash('sha256').update(ip).digest('hex').slice(0, 24)}`
}

export async function POST(req: NextRequest) {
  const ipRl = rateLimitAll(loginIpKey(req), [
    { limit: 15, windowMs: 60_000 },
    { limit: 60, windowMs: 15 * 60_000 },
  ])
  if (!ipRl.ok) {
    return jsonError(`Too many sign-in attempts. Please wait ${ipRl.retryAfterSec} seconds and try again.`, 429)
  }

  let body: unknown
  try { body = await req.json() } catch { return jsonError('Invalid JSON body', 400) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return jsonError('Please provide a valid email and password', 400)

  const email = parsed.data.email.toLowerCase().trim()
  const acctRl = rateLimitAll(`login-acct:${createHash('sha256').update(email).digest('hex').slice(0, 24)}`, [
    { limit: 10, windowMs: 5 * 60_000 },
  ])
  if (!acctRl.ok) {
    return jsonError(`Too many failed attempts for this account. Please wait ${Math.ceil(acctRl.retryAfterSec / 60)} minutes.`, 429)
  }

  const employee = await db.employee.findUnique({ where: { email }, include: { extraRoles: { select: { role: true } } } })

  // Always run scrypt verify to minimize timing side-channels
  if (employee) {
    const pwMatch = verifyPassword(parsed.data.password, employee.passwordHash)
    if (employee.isActive && pwMatch) {
      const roles = [employee.role, ...employee.extraRoles.map(r => r.role as string)].filter((r, i, a) => a.indexOf(r) === i)
      const token = await createSession('EMPLOYEE', employee.id)
      await audit({ userType: 'EMPLOYEE', userId: employee.id, name: employee.name }, 'AUTH_LOGIN', 'Employee', employee.id, 'Signed in')
      const res = NextResponse.json({
        user: {
          id: employee.id,
          userId: employee.id,
          name: employee.name,
          email: employee.email,
          role: employee.role,
          roles,
          userType: 'EMPLOYEE',
          mustChangePassword: employee.mustChangePassword,
        },
        sessionToken: token,
      })
      res.cookies.set(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isSecureRequest(req),
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      })
      return res
    }
  } else {
    // Check auto-generated Client Portal accounts
    const clientUser = await db.clientUser.findUnique({ where: { email } })
    const hashToCheck = clientUser?.passwordHash ?? DUMMY_PASSWORD_HASH
    const pwMatch = verifyPassword(parsed.data.password, hashToCheck)
    if (clientUser && clientUser.isActive && pwMatch) {
      const token = await createSession('CLIENT_USER', clientUser.id)
      await audit({ userType: 'CLIENT_USER', userId: clientUser.id, name: clientUser.name }, 'CLIENT_AUTH_LOGIN', 'ClientUser', clientUser.id, 'Client signed in to portal')
      const res = NextResponse.json({
        user: {
          id: clientUser.id,
          userId: clientUser.id,
          name: clientUser.name,
          email: clientUser.email,
          role: 'CLIENT',
          roles: ['CLIENT'],
          userType: 'CLIENT_USER',
          clientId: clientUser.clientId,
          mustChangePassword: clientUser.mustChangePassword,
        },
        sessionToken: token,
      })
      res.cookies.set(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isSecureRequest(req),
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      })
      return res
    }
  }

  await audit(null, 'AUTH_LOGIN_FAILED', 'Account', null, `Failed sign-in attempt for ${email.slice(0, 3)}***`)
  return jsonError('Invalid email or password', 401)
}
