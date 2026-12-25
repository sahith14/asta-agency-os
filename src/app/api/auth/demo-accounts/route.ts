import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { SESSION_COOKIE, createSession, audit, json, jsonError } from '@/lib/auth'
import { CORE_ROLES, ROLE_LABELS } from '@/lib/constants'
import { isSecureRequest } from '@/lib/upload-security'

/**
 * Local development-only demo role switcher.
 * Triple-gated so it can NEVER execute in production or on a remote host:
 *   1. NODE_ENV !== 'production'
 *   2. ENABLE_TEST_ACCOUNTS === 'true'
 *   3. Request host is loopback (localhost / 127.0.0.1 / [::1])
 *
 * Zero passwords are stored in source code or sent to the browser.
 * Only seeded local/test demo emails (*.local / *.test) are accepted.
 */
function isLocalLoopback(req: NextRequest): boolean {
  const rawHost = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').toLowerCase()
  const host = rawHost.split(':')[0]
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1'
}

function demoEnabled(req: NextRequest): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.ENABLE_TEST_ACCOUNTS === 'true' &&
    isLocalLoopback(req)
  )
}

function isDemoEmail(email: string): boolean {
  const lower = email.toLowerCase().trim()
  return lower.endsWith('.local') || lower.endsWith('.test')
}

export async function GET(req: NextRequest) {
  if (!demoEnabled(req)) {
    return json({ enabled: false, groups: [] }, 404)
  }

  const employees = await db.employee.findMany({
    where: { isActive: true, role: { in: CORE_ROLES as unknown as never[] } },
    select: { id: true, name: true, email: true, role: true, department: true },
    orderBy: { createdAt: 'asc' },
  })

  const order = new Map<string, number>(CORE_ROLES.map((r, i) => [r, i]))
  const items = employees
    .filter(e => isDemoEmail(e.email))
    .sort((a, b) => (order.get(a.role) ?? 99) - (order.get(b.role) ?? 99))
    .map(e => ({ email: e.email, name: e.name, role: ROLE_LABELS[e.role] ?? e.role }))

  return json({
    enabled: true,
    groups: items.length > 0 ? [{ group: 'Roles', items }] : [],
  })
}

const postSchema = z.object({
  email: z.string().email().max(200),
})

export async function POST(req: NextRequest) {
  if (!demoEnabled(req)) {
    return jsonError('Demo sign-in is disabled', 404)
  }

  let body: unknown
  try { body = await req.json() } catch { return jsonError('Invalid JSON body', 400) }
  const parsed = postSchema.safeParse(body)
  if (!parsed.success) return jsonError('Please select a valid demo account', 400)

  const email = parsed.data.email.toLowerCase().trim()
  if (!isDemoEmail(email)) {
    return jsonError('Demo sign-in is restricted to local seeded accounts (.local / .test)', 403)
  }

  const employee = await db.employee.findUnique({
    where: { email },
    include: { extraRoles: { select: { role: true } } },
  })
  if (!employee || !employee.isActive) {
    return jsonError('Demo account not found or inactive', 404)
  }

  const roles = [employee.role, ...employee.extraRoles.map(r => r.role as string)].filter((r, i, a) => a.indexOf(r) === i)
  const token = await createSession('EMPLOYEE', employee.id)
  await audit(
    { userType: 'EMPLOYEE', userId: employee.id, name: employee.name },
    'AUTH_DEMO_LOGIN',
    'Employee',
    employee.id,
    'Signed in via local dev demo switcher',
  )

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
