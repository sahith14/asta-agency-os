import { db } from '@/lib/db'

/**
 * Normalize Indian (10-digit -> 91XXXXXXXXXX) and international phone numbers
 * into digits-only format required by WhatsApp Cloud API & wa.me links.
 */
export function normalizeWhatsAppNumber(raw: string | null | undefined): string | null {
  if (!raw) return null
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length >= 11 && digits.length <= 15) return digits
  return null
}

export function isWhatsAppApiConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID)
}

export function buildWaMeLink(phoneDigits: string, text: string): string {
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`
}

export function formatInrSimple(amount: number): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `₹${amount.toFixed(0)}`
  }
}

export async function sendWhatsAppMessage(params: {
  toPhone: string
  body: string
  kind: 'PAYMENT_REMINDER' | 'CLIENT_LOGIN' | 'MANUAL'
  clientId?: string | null
  invoiceId?: string | null
  projectId?: string | null
}): Promise<{ status: 'SENT' | 'QUEUED_MANUAL' | 'FAILED'; waLink: string | null; providerMessageId?: string | null; error?: string | null }> {
  const digits = normalizeWhatsAppNumber(params.toPhone)
  if (!digits) {
    await db.whatsAppLog.create({
      data: {
        clientId: params.clientId ?? null,
        invoiceId: params.invoiceId ?? null,
        projectId: params.projectId ?? null,
        toPhone: params.toPhone || 'missing',
        kind: params.kind,
        status: 'FAILED',
        messageBody: params.body,
        errorMessage: 'Missing or invalid phone number',
      },
    })
    return { status: 'FAILED', waLink: null, error: 'Missing or invalid phone number' }
  }

  const waLink = buildWaMeLink(digits, params.body)
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID

  // Real Meta WhatsApp Business Cloud API dispatch when configured in .env
  if (accessToken && phoneNumberId) {
    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: digits,
          type: 'text',
          text: { preview_url: true, body: params.body },
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const errMsg = json?.error?.message ?? `WhatsApp API error (${res.status})`
        await db.whatsAppLog.create({
          data: {
            clientId: params.clientId ?? null,
            invoiceId: params.invoiceId ?? null,
            projectId: params.projectId ?? null,
            toPhone: digits,
            kind: params.kind,
            status: 'FAILED',
            messageBody: params.body,
            waLink,
            errorMessage: errMsg,
          },
        })
        return { status: 'FAILED', waLink, error: errMsg }
      }
      const msgId = json?.messages?.[0]?.id ?? null
      await db.whatsAppLog.create({
        data: {
          clientId: params.clientId ?? null,
          invoiceId: params.invoiceId ?? null,
          projectId: params.projectId ?? null,
          toPhone: digits,
          kind: params.kind,
          status: 'SENT',
          messageBody: params.body,
          waLink,
          providerMessageId: msgId,
        },
      })
      return { status: 'SENT', waLink, providerMessageId: msgId }
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : 'Network error calling WhatsApp API'
      await db.whatsAppLog.create({
        data: {
          clientId: params.clientId ?? null,
          invoiceId: params.invoiceId ?? null,
          projectId: params.projectId ?? null,
          toPhone: digits,
          kind: params.kind,
          status: 'FAILED',
          messageBody: params.body,
          waLink,
          errorMessage: errMsg,
        },
      })
      return { status: 'FAILED', waLink, error: errMsg }
    }
  }

  // Honest fallback when Meta API keys are not yet in .env — NEVER fabricate delivery!
  await db.whatsAppLog.create({
    data: {
      clientId: params.clientId ?? null,
      invoiceId: params.invoiceId ?? null,
      projectId: params.projectId ?? null,
      toPhone: digits,
      kind: params.kind,
      status: 'QUEUED_MANUAL',
      messageBody: params.body,
      waLink,
      errorMessage: 'Automatic sending paused — add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to .env',
    },
  })
  return { status: 'QUEUED_MANUAL', waLink }
}

export interface DueReminderCandidate {
  invoiceId: string
  invoiceNumber: string
  clientId: string
  clientName: string
  phone: string | null
  normalizedPhone: string | null
  projectName: string | null
  projectId: string | null
  totalAmount: number
  paidAmount: number
  outstandingAmount: number
  dueDate: string
  daysUntilDue: number
  alreadySentToday: boolean
  messageBody: string
  waLink: string | null
}

/**
 * Find every unpaid / partially paid invoice due within `windowDays` (default 3 days)
 * or already overdue. Uses real Payment sums so partial payments show exact balances.
 */
export async function findDueWhatsAppReminders(windowDays = 3): Promise<DueReminderCandidate[]> {
  const now = new Date()
  const horizon = new Date(now.getTime() + windowDays * 86400_000)
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60_000)

  const [invoices, recentLogs] = await Promise.all([
    db.invoice.findMany({
      where: {
        status: { in: ['SENT', 'OVERDUE'] },
        dueDate: { not: null, lte: horizon },
      },
      include: {
        client: { select: { id: true, name: true, contactName: true, contactPhone: true } },
        project: { select: { id: true, name: true } },
        payments: { select: { amount: true } },
      },
      orderBy: { dueDate: 'asc' },
    }),
    db.whatsAppLog.findMany({
      where: {
        kind: 'PAYMENT_REMINDER',
        createdAt: { gte: dayAgo },
        status: { in: ['SENT', 'QUEUED_MANUAL'] },
      },
      select: { invoiceId: true },
    }),
  ])

  const sentSet = new Set(recentLogs.map(l => l.invoiceId).filter(Boolean))
  const list: DueReminderCandidate[] = []

  for (const inv of invoices) {
    if (!inv.dueDate) continue
    const paidSum = inv.payments.reduce((s, p) => s + p.amount, 0)
    const outstanding = Math.round((inv.amount - paidSum) * 100) / 100
    if (outstanding <= 0.005) continue

    const diffMs = new Date(inv.dueDate).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)
    const daysUntilDue = Math.round(diffMs / 86400_000)
    const whenText =
      daysUntilDue < 0
        ? `was due ${Math.abs(daysUntilDue)} day${Math.abs(daysUntilDue) === 1 ? '' : 's'} ago`
        : daysUntilDue === 0
          ? 'is due today'
          : `is due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`

    const contact = inv.client.contactName?.trim() || inv.client.name
    const planLabel = inv.project?.name ? ` for ${inv.project.name}` : ''
    const dueStr = new Date(inv.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    const messageBody =
      `Hi ${contact},\n\n` +
      `Friendly reminder from ASTA Agency — your payment${planLabel} (Invoice ${inv.number}) of *${formatInrSimple(outstanding)}* ${whenText} (${dueStr}).\n\n` +
      `Please reply here on WhatsApp once completed or if you need any help.\n\nThank you,\nASTA Agency`

    const digits = normalizeWhatsAppNumber(inv.client.contactPhone)
    list.push({
      invoiceId: inv.id,
      invoiceNumber: inv.number,
      clientId: inv.client.id,
      clientName: inv.client.name,
      phone: inv.client.contactPhone,
      normalizedPhone: digits,
      projectName: inv.project?.name ?? null,
      projectId: inv.project?.id ?? null,
      totalAmount: inv.amount,
      paidAmount: paidSum,
      outstandingAmount: outstanding,
      dueDate: inv.dueDate.toISOString(),
      daysUntilDue,
      alreadySentToday: sentSet.has(inv.id),
      messageBody,
      waLink: digits ? buildWaMeLink(digits, messageBody) : null,
    })
  }

  return list
}

export async function runPaymentReminders(windowDays = 3) {
  const candidates = await findDueWhatsAppReminders(windowDays)
  const results: Array<{ invoiceNumber: string; clientName: string; status: string; waLink?: string | null; error?: string | null }> = []
  let sent = 0
  let queuedManual = 0
  let skipped = 0
  let failed = 0

  for (const c of candidates) {
    if (c.alreadySentToday) {
      skipped++
      results.push({ invoiceNumber: c.invoiceNumber, status: 'SKIPPED_DUPLICATE', clientName: c.clientName })
      continue
    }
    const r = await sendWhatsAppMessage({
      toPhone: c.phone ?? '',
      body: c.messageBody,
      kind: 'PAYMENT_REMINDER',
      clientId: c.clientId,
      invoiceId: c.invoiceId,
      projectId: c.projectId,
    })
    if (r.status === 'SENT') sent++
    else if (r.status === 'QUEUED_MANUAL') queuedManual++
    else failed++
    results.push({ invoiceNumber: c.invoiceNumber, clientName: c.clientName, status: r.status, waLink: r.waLink, error: r.error ?? null })
  }

  return {
    apiConfigured: isWhatsAppApiConfigured(),
    windowDays,
    checked: candidates.length,
    sent,
    queuedManual,
    skipped,
    failed,
    results,
  }
}
