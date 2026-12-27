import { db } from '@/lib/db'
import { audit } from '@/lib/auth'
import { sendMail, sanitizeHeaderValue, type SendMailResult } from '@/lib/mailer'

export const DEFAULT_ENQUIRY_RECIPIENT = 'asta@astaportal.online'

export function getEnquiryRecipient(): string {
  const configured = process.env.ENQUIRY_NOTIFY_TO?.trim()
  return configured && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configured)
    ? configured
    : DEFAULT_ENQUIRY_RECIPIENT
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatMarketLabel(market: string | null | undefined): string | null {
  if (market === 'IN') return 'India (INR)'
  if (market === 'GB') return 'United Kingdom (GBP)'
  return null
}

function formatTimestamp(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(date) + ' IST'
}

export interface EnquiryEmailPayload {
  reference: string
  name: string
  email: string | null
  phone: string | null
  companyName: string | null
  service: string
  market: string | null
  budget: string | null
  timeline: string | null
  contactMethod: string
  message: string
  createdAt: Date
}

export function buildEnquiryEmail(e: EnquiryEmailPayload): {
  subject: string
  html: string
  text: string
  replyTo?: string
} {
  const safeNameHeader = sanitizeHeaderValue(e.name, 100)
  const subject = `New Website Enquiry — ASTA | ${safeNameHeader}`
  const marketLabel = formatMarketLabel(e.market)
  const submittedAt = formatTimestamp(e.createdAt)
  const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://astaportal.online').replace(/\/+$/, '')
  const portalEnquiriesUrl = `${appUrl}/app/enquiries`

  const rows: Array<{ label: string; value: string }> = [
    { label: 'Client Name', value: e.name },
    ...(e.email ? [{ label: 'Email Address', value: e.email }] : []),
    ...(e.phone ? [{ label: 'Phone Number', value: e.phone }] : []),
    ...(e.companyName ? [{ label: 'Business / Company', value: e.companyName }] : []),
    { label: 'Selected Service', value: e.service },
    ...(marketLabel ? [{ label: 'Country / Market', value: marketLabel }] : []),
    ...(e.budget ? [{ label: 'Project Budget', value: e.budget }] : []),
    ...(e.timeline ? [{ label: 'Project Timeline', value: e.timeline }] : []),
    { label: 'Preferred Contact', value: e.contactMethod.replaceAll('_', ' ') },
    { label: 'Submitted', value: submittedAt },
    { label: 'Reference ID', value: e.reference },
  ]

  const htmlRows = rows
    .map(
      r => `
        <tr>
          <td style="padding:11px 16px;border-bottom:1px solid #262626;color:#9a9a9a;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;width:185px;vertical-align:top;">
            ${escapeHtml(r.label)}
          </td>
          <td style="padding:11px 16px;border-bottom:1px solid #262626;color:#ffffff;font-size:14px;line-height:1.45;vertical-align:top;">
            ${escapeHtml(r.value)}
          </td>
        </tr>`,
    )
    .join('')

  const escapedMessage = escapeHtml(e.message).replace(/\r?\n/g, '<br />')

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#080808;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Manrope,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#080808;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#111111;border:1px solid #292929;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="background:#000000;padding:24px 28px;border-bottom:1px solid #292929;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;">
                    ASTA
                  </td>
                  <td align="right" style="color:#a3a3a3;font-size:12px;font-family:'SFMono-Regular',Consolas,monospace;">
                    ${escapeHtml(e.reference)}
                  </td>
                </tr>
              </table>
              <p style="margin:14px 0 0;color:#ffffff;font-size:22px;font-weight:600;line-height:1.25;">
                New Website Enquiry
              </p>
              <p style="margin:6px 0 0;color:#a3a3a3;font-size:13px;">
                Submitted via the ASTA website contact form · ${escapeHtml(submittedAt)}
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 12px 6px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
                ${htmlRows}
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 28px 10px;">
              <p style="margin:0 0 10px;color:#9a9a9a;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;">
                Enquiry Message
              </p>
              <div style="background:#181818;border:1px solid #292929;border-radius:10px;padding:16px 18px;color:#f4f4f4;font-size:14px;line-height:1.65;">
                ${escapedMessage}
              </div>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 28px 28px;">
              <a href="${escapeHtml(portalEnquiriesUrl)}" style="display:inline-block;background:#ffffff;color:#000000;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:12px 20px;border-radius:999px;">
                Open in AgencyOS →
              </a>
              <p style="margin:18px 0 0;color:#737373;font-size:11px;line-height:1.5;">
                This notification references enquiry <strong>${escapeHtml(e.reference)}</strong> stored in ASTA AgencyOS.<br />
                Direct reply goes to the client email when provided.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  const textLines = [
    `NEW WEBSITE ENQUIRY — ASTA`,
    `Reference: ${e.reference}`,
    `========================================`,
    ...rows.map(r => `${r.label}: ${r.value}`),
    ``,
    `MESSAGE:`,
    e.message,
    ``,
    `Open in AgencyOS: ${portalEnquiriesUrl}`,
  ]

  return {
    subject,
    html,
    text: textLines.join('\n'),
    ...(e.email ? { replyTo: sanitizeHeaderValue(e.email, 254) } : {}),
  }
}

export interface EnquiryDeliveryOutcome {
  sent: boolean
  status: 'SENT' | 'FAILED' | 'NOT_CONFIGURED'
  provider: SendMailResult['provider']
  error?: string
  messageId?: string
}

/**
 * Send (or retry) the notification email for an existing SiteEnquiry record.
 * Never creates a duplicate enquiry. Always persists delivery status & timestamps.
 */
export async function deliverEnquiryEmail(
  enquiryId: string,
  actor?: { userType: string; userId?: string; name: string } | null,
): Promise<EnquiryDeliveryOutcome> {
  const enquiry = await db.siteEnquiry.findUnique({ where: { id: enquiryId } })
  if (!enquiry) {
    return { sent: false, status: 'FAILED', provider: 'none', error: 'Enquiry not found' }
  }

  const email = buildEnquiryEmail({
    reference: enquiry.reference,
    name: enquiry.name,
    email: enquiry.email,
    phone: enquiry.phone,
    companyName: enquiry.companyName,
    service: enquiry.service,
    market: enquiry.market,
    budget: enquiry.budget,
    timeline: enquiry.timeline,
    contactMethod: enquiry.contactMethod,
    message: enquiry.message,
    createdAt: enquiry.createdAt,
  })

  const recipient = getEnquiryRecipient()
  const now = new Date()
  const result = await sendMail({
    to: recipient,
    subject: email.subject,
    html: email.html,
    text: email.text,
    replyTo: email.replyTo,
  })

  const nextStatus: EnquiryDeliveryOutcome['status'] = result.sent
    ? 'SENT'
    : result.provider === 'none'
      ? 'NOT_CONFIGURED'
      : 'FAILED'

  await db.siteEnquiry.update({
    where: { id: enquiry.id },
    data: {
      emailStatus: nextStatus,
      emailError: result.sent ? null : (result.error ?? 'Email delivery failed').slice(0, 400),
      emailSentAt: result.sent ? now : enquiry.emailSentAt,
      emailAttempts: { increment: 1 },
      emailLastAttemptAt: now,
      emailMessageId: result.messageId ?? enquiry.emailMessageId,
    },
  })

  await audit(
    actor ?? null,
    result.sent ? 'ENQUIRY_EMAIL_SENT' : 'ENQUIRY_EMAIL_FAILED',
    'SiteEnquiry',
    enquiry.id,
    result.sent
      ? `Enquiry email delivered for ${enquiry.reference} to ${recipient} via ${result.provider}`
      : `Enquiry email ${nextStatus.toLowerCase()} for ${enquiry.reference}: ${result.error ?? 'unknown error'}`,
  )

  return {
    sent: result.sent,
    status: nextStatus,
    provider: result.provider,
    error: result.error,
    messageId: result.messageId,
  }
}
