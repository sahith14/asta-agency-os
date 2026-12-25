import { NextRequest } from 'next/server'
import { createHash } from 'crypto'
import { z } from 'zod'
import { db } from '@/lib/db'
import { generateToken, hashToken, audit, notify, json, jsonError } from '@/lib/auth'
import { sendMail, smtpConfigured } from '@/lib/mailer'
import { publicOrigin } from '@/lib/public-origin'
import { rateLimitAll } from '@/lib/rate-limit'

const schema = z.object({ email: z.string().email().max(200) })

function ipKey(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  return `forgot-ip:${createHash('sha256').update(ip).digest('hex').slice(0, 24)}`
}

// Password recovery:
// - Rate-limited per IP and per account.
// - Single-use SHA-256-hashed token recorded server-side (1-hour expiry).
// - When SMTP is configured, emails the reset link directly to the user.
// - Always notifies active Founders so a manual reset can be completed when email isn't configured.
// - Plaintext tokens are never returned to the requester.
export async function POST(req: NextRequest) {
  const ipRl = rateLimitAll(ipKey(req), [
    { limit: 5, windowMs: 15 * 60_000 },
    { limit: 15, windowMs: 24 * 3600_000 },
  ])
  if (!ipRl.ok) {
    return jsonError(`Too many reset requests. Please try again in ${Math.ceil(ipRl.retryAfterSec / 60)} minutes.`, 429)
  }

  let body: unknown
  try { body = await req.json() } catch { return jsonError('Invalid JSON body', 400) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return jsonError('Please provide a valid email address', 400)

  const email = parsed.data.email.toLowerCase().trim()
  const acctRl = rateLimitAll(`forgot-acct:${createHash('sha256').update(email).digest('hex').slice(0, 24)}`, [
    { limit: 3, windowMs: 15 * 60_000 },
  ])
  if (!acctRl.ok) {
    // Still return generic success to avoid account-existence probing
    return json({ message: 'If an account exists for this address, a reset request has been recorded.' })
  }

  const employee = await db.employee.findUnique({ where: { email } })
  let mailSent = false

  if (employee && employee.isActive) {
    const token = generateToken()
    await db.passwordResetToken.create({
      data: {
        token: hashToken(token),
        userType: 'EMPLOYEE',
        userId: employee.id,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60),
      },
    })

    if (smtpConfigured()) {
      const resetUrl = `${publicOrigin(req)}/reset-password?token=${token}`
      const res = await sendMail({
        to: employee.email,
        subject: 'ASTA Agency OS — Password Reset Link',
        text: `Hi ${employee.name},\n\nUse this single-use link (valid for 1 hour) to reset your password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this message.`,
        html: `<p>Hi ${employee.name},</p><p>Use this single-use link (valid for 1 hour) to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you did not request this, you can safely ignore this message.</p>`,
      })
      mailSent = res.sent
    }

    if (!mailSent) {
      const owners = await db.employee.findMany({ where: { role: 'OWNER', isActive: true }, select: { id: true } })
      await Promise.all(
        owners.map(o =>
          notify(
            'EMPLOYEE',
            o.id,
            'PASSWORD_RESET_REQUEST',
            `Password reset requested: ${employee.name}`,
            `${employee.email} requested a password reset. Issue a temporary password from Team management.`,
            '/app/team',
          ),
        ),
      )
    }

    await audit(
      { userType: 'SYSTEM', name: 'Password recovery' },
      'AUTH_RESET_REQUESTED',
      'Employee',
      employee.id,
      `Password reset requested for ${email.slice(0, 3)}*** (${mailSent ? 'reset link emailed' : 'Founder notified'})`,
    )
  }

  return json({
    message: smtpConfigured()
      ? 'If an active account exists for this address, a password reset link has been emailed.'
      : 'If an active account exists for this address, a reset request has been recorded and the Founder has been notified.',
    emailConfigured: smtpConfigured(),
  })
}
