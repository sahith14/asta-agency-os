import { createTransport, type Transporter } from 'nodemailer'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MAILER — automated email, honestly env-gated
 * ─────────────────────────────────────────────────────────────────────────────
 * Real SMTP delivery through nodemailer when the environment provides
 * credentials:
 *   SMTP_HOST   — e.g. smtp.gmail.com
 *   SMTP_PORT   — 465 (TLS) / 587 (STARTTLS)
 *   SMTP_USER   — the SMTP username (e.g. a Gmail address with an app password)
 *   SMTP_PASS   — the SMTP password / app password
 *   MAIL_FROM   — optional "ASTA AGENCY <hello@example.com>" From header
 * Without these, the portal cannot invent an email backend — features that
 * need mail return `sent: false` and surface their links to the admin
 * instead, so nothing silently pretends to have been delivered.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface SendMailInput {
  to: string
  subject: string
  html: string
  text: string
}

export interface SendMailResult {
  sent: boolean
  error?: string
}

export function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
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

/** Send one email. Unconfigured SMTP returns { sent: false } — never a fake success. */
export async function sendMail(input: SendMailInput): Promise<SendMailResult> {
  if (!smtpConfigured()) {
    return { sent: false, error: 'SMTP email is not configured on this deployment — share the link directly instead.' }
  }
  try {
    await transporter().sendMail({
      from: process.env.MAIL_FROM ?? (process.env.SMTP_USER as string),
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    })
    return { sent: true }
  } catch (e) {
    return { sent: false, error: e instanceof Error ? e.message : 'Email delivery failed' }
  }
}
