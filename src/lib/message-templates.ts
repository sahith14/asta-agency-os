/**
 * ─────────────────────────────────────────────────────────────────────────────
 * REUSABLE ONE-CLICK MESSAGE DISPATCH TEMPLATES
 * ─────────────────────────────────────────────────────────────────────────────
 * Generates valid, URL-encoded `wa.me` links and `mailto:` drafts.
 * IMPORTANT: These open a prefilled draft in WhatsApp or the user's mail client.
 * They NEVER auto-send messages or claim a message was delivered or read.
 */

export type MessageTemplateType =
  | 'enquiry_reply'
  | 'proposal_sent'
  | 'review_link'
  | 'call_sheet'
  | 'shoot_reminder'
  | 'invoice_reminder'

export interface MessageContext {
  clientName?: string | null
  projectName?: string | null
  quoteReference?: string | null
  invoiceReference?: string | null
  amountLabel?: string | null
  dueDateLabel?: string | null
  shootDateLabel?: string | null
  reviewLink?: string | null
  proposalLink?: string | null
  callSheetLink?: string | null
  contactName?: string | null
  agencyName?: string | null
}

/** Normalize phone number to international digits only for wa.me links. */
export function normalizeWhatsAppPhone(raw: string | null | undefined): string | null {
  if (!raw) return null
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) return null
  return digits
}

export function buildMessageTemplate(
  type: MessageTemplateType,
  ctx: MessageContext,
): { subject: string; body: string } {
  const client = ctx.clientName?.trim() || 'there'
  const agency = ctx.agencyName?.trim() || 'ASTA AGENCY'
  const project = ctx.projectName?.trim() || 'your project'
  const signoff = ctx.contactName?.trim() ? `\n\nBest regards,\n${ctx.contactName.trim()}\n${agency}` : `\n\nBest regards,\n${agency}`

  switch (type) {
    case 'enquiry_reply':
      return {
        subject: `Thank you for your enquiry — ${agency}`,
        body: `Hi ${client},\n\nThank you for reaching out to ${agency} regarding ${project}. We have reviewed your brief and would love to discuss scope, schedule, and next steps.\n\nPlease let us know a convenient time for a short call.${signoff}`,
      }
    case 'proposal_sent':
      return {
        subject: `Proposal ${ctx.quoteReference ? `${ctx.quoteReference} ` : ''}— ${project}`,
        body: `Hi ${client},\n\nYour proposal${ctx.quoteReference ? ` (${ctx.quoteReference})` : ''} for ${project} is ready to review${ctx.amountLabel ? ` — Total: ${ctx.amountLabel}` : ''}.${ctx.proposalLink ? `\n\nView & accept proposal:\n${ctx.proposalLink}` : ''}${ctx.dueDateLabel ? `\n\nValid until: ${ctx.dueDateLabel}` : ''}\n\nPlease reach out if you have any questions.${signoff}`,
      }
    case 'review_link':
      return {
        subject: `Video ready for your review — ${project}`,
        body: `Hi ${client},\n\nThe latest cut for ${project} is ready for your review.${ctx.reviewLink ? `\n\nWatch, comment, and approve here:\n${ctx.reviewLink}` : ''}\n\nYou can leave timestamped feedback directly on the video, request revisions, or approve to lock the final cut.${signoff}`,
      }
    case 'call_sheet':
      return {
        subject: `Call Sheet — ${project}${ctx.shootDateLabel ? ` (${ctx.shootDateLabel})` : ''}`,
        body: `Hi ${client},\n\nHere is the call sheet for ${project}${ctx.shootDateLabel ? ` scheduled on ${ctx.shootDateLabel}` : ''}.${ctx.callSheetLink ? `\n\nCall sheet link:\n${ctx.callSheetLink}` : ''}\n\nPlease confirm location access and on-site contact details.${signoff}`,
      }
    case 'shoot_reminder':
      return {
        subject: `Upcoming shoot reminder — ${project}`,
        body: `Hi ${client},\n\nQuick reminder that our shoot for ${project} is coming up${ctx.shootDateLabel ? ` on ${ctx.shootDateLabel}` : ''}.${ctx.callSheetLink ? `\n\nCall sheet:\n${ctx.callSheetLink}` : ''}\n\nPlease let us know if anything has changed on site.${signoff}`,
      }
    case 'invoice_reminder':
      return {
        subject: `Invoice ${ctx.invoiceReference ? `${ctx.invoiceReference} ` : ''}reminder — ${agency}`,
        body: `Hi ${client},\n\nThis is a friendly reminder regarding invoice${ctx.invoiceReference ? ` ${ctx.invoiceReference}` : ''}${ctx.amountLabel ? ` with an outstanding balance of ${ctx.amountLabel}` : ''}${ctx.dueDateLabel ? ` (due ${ctx.dueDateLabel})` : ''}.\n\nPlease let us know if you need any details or if payment has already been initiated.${signoff}`,
      }
  }
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  const digits = normalizeWhatsAppPhone(phone)
  if (!digits) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

export function buildMailtoUrl(email: string | null | undefined, subject: string, body: string): string | null {
  const clean = email?.trim()
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return null
  return `mailto:${encodeURIComponent(clean)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
