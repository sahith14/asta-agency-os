import { NextRequest } from 'next/server'
import { createHash } from 'crypto'
import { db } from '@/lib/db'
import { json, jsonError } from '@/lib/auth'
import { rateLimitAll } from '@/lib/rate-limit'
import { hashShareToken } from '@/lib/share-tokens'

function ipKey(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  return `pub-quote:${createHash('sha256').update(ip).digest('hex').slice(0, 20)}`
}

/**
 * GET /api/public/quote/[token]
 * Public monochrome proposal view — never exposes internalNotes, tokenHash,
 * unrelated client data, or fabricated company registration/bank details.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const rl = rateLimitAll(ipKey(req), [{ limit: 60, windowMs: 60_000 }])
  if (!rl.ok) return jsonError('Too many requests. Please wait a moment.', 429)

  const { token } = await ctx.params
  if (!token || token.length < 24 || token.length > 128) {
    return jsonError('Invalid proposal link', 404)
  }

  const proposal = await db.proposal.findUnique({
    where: { tokenHash: hashShareToken(token) },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!proposal) return jsonError('Proposal not found', 404)
  if (proposal.status === 'DRAFT') return jsonError('This proposal has not been issued yet.', 404)
  if (proposal.status === 'REVOKED' || (proposal.revokedAt && proposal.status !== 'SUPERSEDED' && proposal.status !== 'ACCEPTED')) {
    return json({ state: 'REVOKED', message: 'This proposal link has been revoked by the agency.' }, 410)
  }
  if (proposal.status === 'SUPERSEDED') {
    return json({ state: 'SUPERSEDED', message: 'This proposal has been superseded by an updated version. Please ask your contact for the latest link.' }, 410)
  }
  const expiresAt = proposal.tokenExpiresAt ?? proposal.expiryDate
  if (proposal.status !== 'ACCEPTED' && ((expiresAt && expiresAt < new Date()) || proposal.status === 'EXPIRED')) {
    return json({ state: 'EXPIRED', message: 'This proposal has expired. Please contact ASTA Agency for an updated quote.' }, 410)
  }

  if (proposal.status === 'SENT') {
    await db.proposal.update({
      where: { id: proposal.id },
      data: { status: 'VIEWED', viewedAt: proposal.viewedAt ?? new Date() },
    }).catch(() => {})
  }

  // Optional configured agency info from AppSetting (never fabricate missing fields)
  const settings = await db.appSetting.findMany({
    where: { key: { in: ['agencyName', 'agencyEmail', 'agencyPhone', 'agencyAddress', 'agencyTaxId'] } },
  })
  const agency = Object.fromEntries(settings.map(s => [s.key, s.value]))

  return json({
    state: proposal.status === 'SENT' ? 'VIEWED' : proposal.status,
    agency: {
      name: agency.agencyName || 'ASTA AGENCY',
      email: agency.agencyEmail || null,
      phone: agency.agencyPhone || null,
      address: agency.agencyAddress || null,
      taxId: agency.agencyTaxId || null,
    },
    proposal: {
      reference: proposal.reference,
      version: proposal.version,
      status: proposal.status === 'SENT' ? 'VIEWED' : proposal.status,
      title: proposal.title,
      clientName: proposal.clientName,
      clientEmail: proposal.clientEmail,
      clientPhone: proposal.clientPhone,
      companyName: proposal.companyName,
      market: proposal.market,
      currency: proposal.currency,
      oneTimeSubtotal: proposal.oneTimeSubtotal,
      recurringSubtotal: proposal.recurringSubtotal,
      discountAmount: proposal.discountAmount,
      taxEnabled: proposal.taxEnabled,
      taxLabel: proposal.taxLabel,
      taxRate: proposal.taxRate,
      taxAmount: proposal.taxAmount,
      grandTotal: proposal.grandTotal,
      depositPercent: proposal.depositPercent,
      depositAmount: proposal.depositAmount,
      balanceAmount: proposal.balanceAmount,
      scope: proposal.scope,
      deliverablesSummary: proposal.deliverablesSummary,
      timeline: proposal.timeline,
      revisionTerms: proposal.revisionTerms,
      paymentTerms: proposal.paymentTerms,
      additionalTerms: proposal.additionalTerms,
      issueDate: proposal.issueDate,
      expiryDate: proposal.expiryDate,
      acceptedAt: proposal.acceptedAt,
      acceptedByName: proposal.acceptedByName,
      items: proposal.items.map(i => ({
        id: i.id,
        name: i.name,
        description: i.description,
        isCustom: i.isCustom,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        discount: i.discount,
        unit: i.unit,
        recurring: i.recurring,
        lineSubtotal: i.lineSubtotal,
        lineTotal: i.lineTotal,
      })),
    },
  })
}
