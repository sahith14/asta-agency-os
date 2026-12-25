import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { hashPassword, hashToken, audit, json, jsonError } from '@/lib/auth'
import { rateLimitAll } from '@/lib/rate-limit'
import { createHash } from 'crypto'

/**
 * Complete a password reset started via /api/auth/forgot-password.
 * The token is single-use, expires after 1 hour, and only its sha256 hash is
 * stored. On success every session for the account is revoked, so the user
 * must sign in again with the new password.
 */
const schema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i, 'Invalid reset token'),
  newPassword: z.string().min(1).max(200),
})

function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return 'New password must be at least 10 characters long'
  if (!/[A-Za-z]/.test(pw)) return 'Password must include at least one letter'
  if (!/[0-9]/.test(pw)) return 'Password must include at least one number'
  return null
}

export async function POST(req: NextRequest) {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  const rl = rateLimitAll(`reset-ip:${createHash('sha256').update(ip).digest('hex').slice(0, 24)}`, [
    { limit: 10, windowMs: 15 * 60_000 },
  ])
  if (!rl.ok) return jsonError(`Too many reset attempts. Please wait ${Math.ceil(rl.retryAfterSec / 60)} minutes.`, 429)

  let body: unknown
  try { body = await req.json() } catch { return jsonError('Invalid JSON body', 400) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)

  const pwProblem = passwordProblem(parsed.data.newPassword)
  if (pwProblem) return jsonError(pwProblem, 400)

  const record = await db.passwordResetToken.findUnique({ where: { token: hashToken(parsed.data.token) } })
  if (!record || record.consumedAt || record.expiresAt < new Date()) {
    return jsonError('This reset link is invalid or has expired. Please request a new one.', 400)
  }

  if (record.userType === 'EMPLOYEE') {
    const emp = await db.employee.findUnique({ where: { id: record.userId } })
    if (!emp || !emp.isActive) return jsonError('This reset link is invalid or has expired. Please request a new one.', 400)
    await db.employee.update({
      where: { id: emp.id },
      data: { passwordHash: hashPassword(parsed.data.newPassword), mustChangePassword: false },
    })
    await db.session.deleteMany({ where: { userType: 'EMPLOYEE', userId: emp.id } })
    await db.passwordResetToken.update({ where: { id: record.id }, data: { consumedAt: new Date() } })
    await audit({ userType: 'EMPLOYEE', userId: emp.id, name: emp.name }, 'AUTH_PASSWORD_RESET', 'Employee', emp.id, 'Password reset via one-time link (all sessions revoked)')
    return json({ ok: true })
  }

  return jsonError('This reset link is invalid or has expired. Please request a new one.', 400)
}
