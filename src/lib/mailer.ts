import { createTransport, type Transporter } from 'nodemailer'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MAILER — server-side transactional email (Resend HTTP API or SMTP)
 * ─────────────────────────────────────────────────────────────────────────────
 * Supported providers (checked in order):
 *   1. Resend API (preferred for Render / serverless):
 *        RESEND_API_KEY — server-side API key (never exposed to browser)
 *        MAIL_FROM      — verified sender, e.g. "ASTA AGENCY <noreply@astaportal.online>"
 *   2. SMTP via nodemailer:
 *        SMTP_HOST, SMTP_PORT (465/587), SMTP_USER, SMTP_PASS, MAIL_FROM
 *
 * When no provider credentials are present, returns `{ sent: false, provider: 'none' }`
 * so nothing silently pretends to have delivered an email.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface SendMailInput {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
}

export interface SendMailResult {
  sent: boolean
  provider: 'resend' | 'smtp' | 'none'
  messageId?: string
  error?: string
}

/** Strip CR/LF/NUL control chars to prevent email header injection. */
export function sanitizeHeaderValue(value: string, maxLen = 200): string {
  return value.replace(/[\r\n\0\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

export function resendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.MAIL_FROM?.trim())
}

export function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim())
}

export function emailConfigured(): boolean {
  return resendConfigured() || smtpConfigured()
}

let cached: Transporter | null = null

function transporter(): Transporter {
  if (!cached) {
    const host = process.env.SMTP_HOST as string
    const port = Number(process.env.SMTP_PORT ?? 587)
    cached = createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER as string, pass: process.env.SMTP_PASS as string },
    })
  }
  return cached
}

/** Send one transactional email. Never fakes delivery when unconfigured. */
export async function sendMail(input: SendMailInput): Promise<SendMailResult> {
  const to = sanitizeHeaderValue(input.to, 254)
  const subject = sanitizeHeaderValue(input.subject, 200)
  const replyTo = input.replyTo ? sanitizeHeaderValue(input.replyTo, 254) : undefined

  if (resendConfigured()) {
    const from = sanitizeHeaderValue(process.env.MAIL_FROM as string, 254)
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject,
          html: input.html,
          text: input.text,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
        signal: AbortSignal.timeout(12_000),
      })
      const data = await res.json().catch(() => ({})) as { id?: string; message?: string; error?: { message?: string } }
      if (!res.ok) {
        const msg = data.message ?? data.error?.message ?? `Email provider returned HTTP ${res.status}`
        return { sent: false, provider: 'resend', error: msg.slice(0, 300) }
      }
      return { sent: true, provider: 'resend', messageId: data.id }
    } catch (e) {
      return {
        sent: false,
        provider: 'resend',
        error: e instanceof Error ? e.message.slice(0, 300) : 'Email delivery failed',
      }
    }
  }

  if (smtpConfigured()) {
    const from = sanitizeHeaderValue(process.env.MAIL_FROM ?? (process.env.SMTP_USER as string), 254)
    try {
      const info = await transporter().sendMail({
        from,
        to,
        subject,
        text: input.text,
        html: input.html,
        ...(replyTo ? { replyTo } : {}),
      })
      return { sent: true, provider: 'smtp', messageId: typeof info.messageId === 'string' ? info.messageId : undefined }
    } catch (e) {
      return {
        sent: false,
        provider: 'smtp',
        error: e instanceof Error ? e.message.slice(0, 300) : 'Email delivery failed',
      }
    }
  }

  return {
    sent: false,
    provider: 'none',
    error: 'Transactional email provider is not configured (set RESEND_API_KEY + MAIL_FROM, or SMTP_HOST/SMTP_USER/SMTP_PASS).',
  }
}
