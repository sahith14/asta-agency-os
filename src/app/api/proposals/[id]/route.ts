import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { publicOrigin } from '@/lib/public-origin'
import { generateShareToken, hashShareToken } from '@/lib/share-tokens'
import {
  PROPOSAL_ROLES,
  computeProposalTotals,
  defaultTaxForMarket,
  proposalItemInputSchema,
} from '@/lib/proposals'

const updateSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  clientName: z.string().trim().min(2).max(140).optional(),
  clientEmail: z.string().trim().email().max(160).nullable().optional().or(z.literal('')),
  clientPhone: z.string().trim().max(40).nullable().optional(),
  companyName: z.string().trim().max(140).nullable().optional(),
  market: z.enum(['IN', 'GB']).optional(),
  taxEnabled: z.boolean().optional(),
  taxLabel: z.string().trim().max(40).nullable().optional(),
  taxRate: z.number().min(0).max(50).optional(),
  depositPercent: z.number().min(0).max(100).optional(),
  discountAmount: z.number().min(0).max(50_000_000).optional(),
  scope: z.string().trim().max(5000).nullable().optional(),
  deliverablesSummary: z.string().trim().max(3000).nullable().optional(),
  timeline: z.string().trim().max(1000).nullable().optional(),
  revisionTerms: z.string().trim().max(1500).nullable().optional(),
  paymentTerms: z.string().trim().max(2000).nullable().optional(),
  additionalTerms: z.string().trim().max(3000).nullable().optional(),
  internalNotes: z.string().trim().max(3000).nullable().optional(),
  expiryDate: z.string().datetime().nullable().optional(),
  items: z.array(proposalItemInputSchema).max(50).optional(),
})

const actionSchema = z.object({
  action: z.enum(['issue', 'regenerateLink', 'revoke', 'decline', 'newVersion']),
  expiresInDays: z.number().int().min(1).max(120).default(14),
})

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (PROPOSAL_ROLES as readonly string[]).includes(r))) {
    return jsonError('You do not have permission to view this proposal', 403)
  }

  const { id } = await ctx.params
  const proposal = await db.proposal.findUnique({
    where: { id },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!proposal) return jsonError('Proposal not found', 404)

  const [enquiry, client, project, invoice] = await Promise.all([
    proposal.enquiryId ? db.siteEnquiry.findUnique({ where: { id: proposal.enquiryId }, select: { id: true, reference: true, status: true } }) : null,
    proposal.clientId ? db.client.findUnique({ where: { id: proposal.clientId }, select: { id: true, name: true } }) : null,
    proposal.projectId ? db.project.findUnique({ where: { id: proposal.projectId }, select: { id: true, reference: true, name: true, serviceType: true } }) : null,
    proposal.invoiceId ? db.invoice.findUnique({ where: { id: proposal.invoiceId }, select: { id: true, number: true, status: true, amount: true } }) : null,
  ])

  const { tokenHash: _th, ...safe } = proposal
  void _th
  return json({ proposal: safe, linked: { enquiry, client, project, invoice } })
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (PROPOSAL_ROLES as readonly string[]).includes(r))) {
    return jsonError('Only authorised managers can edit proposals', 403)
  }

  const { id } = await ctx.params
  const existing = await db.proposal.findUnique({
    where: { id },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!existing) return jsonError('Proposal not found', 404)
  if (existing.status !== 'DRAFT') {
    return jsonError(
      `Cannot edit a ${existing.status.toLowerCase()} proposal. Issued proposals are immutable — create a new version instead.`,
      422,
    )
  }

  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  const market = (data.market ?? existing.market) === 'IN' ? 'IN' : 'GB'
  const currency = market === 'IN' ? 'INR' : 'GBP'
  const defTax = defaultTaxForMarket(market)
  const taxEnabled = data.taxEnabled ?? existing.taxEnabled
  const taxRate = data.taxRate ?? existing.taxRate ?? defTax.taxRate
  const depositPercent = data.depositPercent ?? existing.depositPercent
  const globalDiscount = data.discountAmount ?? existing.discountAmount

  const itemsSource = data.items
    ? data.items
    : existing.items.map(i => ({
        catalogItemId: i.catalogItemId,
        isCustom: i.isCustom,
        name: i.name,
        description: i.description,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        discount: i.discount,
        unit: i.unit,
        recurring: i.recurring,
      }))

  const totals = computeProposalTotals(itemsSource, {
    market,
    currency,
    taxEnabled,
    taxRate,
    depositPercent,
    globalDiscount,
  })

  const updated = await db.$transaction(async (tx) => {
    if (data.items) {
      await tx.proposalItem.deleteMany({ where: { proposalId: id } })
      await tx.proposalItem.createMany({
        data: totals.items.map(it => ({
          proposalId: id,
          catalogItemId: it.catalogItemId ?? null,
          isCustom: it.isCustom,
          name: it.name,
          description: it.description ?? null,
          market: it.market,
          currency: it.currency,
          unitPrice: it.unitPrice,
          quantity: it.quantity,
          discount: it.discount,
          unit: it.unit,
          recurring: it.recurring,
          lineSubtotal: it.lineSubtotal,
          lineTotal: it.lineTotal,
          sortOrder: it.sortOrder,
        })),
      })
    }

    return tx.proposal.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.clientName !== undefined ? { clientName: data.clientName } : {}),
        ...(data.clientEmail !== undefined ? { clientEmail: data.clientEmail === '' ? null : data.clientEmail } : {}),
        ...(data.clientPhone !== undefined ? { clientPhone: data.clientPhone } : {}),
        ...(data.companyName !== undefined ? { companyName: data.companyName } : {}),
        ...(data.scope !== undefined ? { scope: data.scope } : {}),
        ...(data.deliverablesSummary !== undefined ? { deliverablesSummary: data.deliverablesSummary } : {}),
        ...(data.timeline !== undefined ? { timeline: data.timeline } : {}),
        ...(data.revisionTerms !== undefined ? { revisionTerms: data.revisionTerms } : {}),
        ...(data.paymentTerms !== undefined ? { paymentTerms: data.paymentTerms } : {}),
        ...(data.additionalTerms !== undefined ? { additionalTerms: data.additionalTerms } : {}),
        ...(data.internalNotes !== undefined ? { internalNotes: data.internalNotes } : {}),
        ...(data.expiryDate !== undefined ? { expiryDate: data.expiryDate ? new Date(data.expiryDate) : null } : {}),
        market,
        currency,
        oneTimeSubtotal: totals.oneTimeSubtotal,
        recurringSubtotal: totals.recurringSubtotal,
        discountAmount: totals.discountAmount,
        taxEnabled,
        taxLabel: data.taxLabel ?? existing.taxLabel ?? defTax.taxLabel,
        taxRate,
        taxAmount: totals.taxAmount,
        grandTotal: totals.grandTotal,
        depositPercent: totals.depositPercent,
        depositAmount: totals.depositAmount,
        balanceAmount: totals.balanceAmount,
      },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    })
  })

  const { tokenHash: _th, ...safe } = updated
  void _th
  return json({ proposal: safe })
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (PROPOSAL_ROLES as readonly string[]).includes(r))) {
    return jsonError('Only authorised managers can perform proposal actions', 403)
  }

  const { id } = await ctx.params
  const existing = await db.proposal.findUnique({
    where: { id },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!existing) return jsonError('Proposal not found', 404)

  const { data, error: vErr } = await parseBody(req, actionSchema)
  if (vErr) return vErr

  if (data.action === 'issue' || data.action === 'regenerateLink') {
    if (existing.items.length === 0) {
      return jsonError('Add at least one line item before issuing a proposal.', 422)
    }
    if (data.action === 'issue' && existing.status !== 'DRAFT') {
      return jsonError(`Only draft proposals can be issued (current: ${existing.status}).`, 422)
    }
    if (data.action === 'regenerateLink' && !['SENT', 'VIEWED'].includes(existing.status)) {
      return jsonError('Cannot regenerate link for this proposal status.', 422)
    }

    const rawToken = generateShareToken()
    const tokenHash = hashShareToken(rawToken)
    const now = new Date()
    const expiresAt = existing.expiryDate && existing.expiryDate > now
      ? existing.expiryDate
      : new Date(now.getTime() + data.expiresInDays * 86400_000)

    const updated = await db.proposal.update({
      where: { id },
      data: {
        tokenHash,
        tokenExpiresAt: expiresAt,
        expiryDate: expiresAt,
        revokedAt: null,
        status: data.action === 'issue' ? 'SENT' : existing.status,
        issueDate: existing.issueDate ?? now,
      },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    })

    await audit(
      { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
      data.action === 'issue' ? 'PROPOSAL_ISSUED' : 'PROPOSAL_LINK_REGENERATED',
      'Proposal',
      id,
      `${data.action === 'issue' ? 'Issued' : 'Regenerated link for'} proposal ${existing.reference} v${existing.version}`,
    )

    const { tokenHash: _th, ...safe } = updated
    void _th
    const url = `${publicOrigin(req)}/quote/${rawToken}`
    return json({ proposal: safe, token: rawToken, url })
  }

  if (data.action === 'revoke') {
    if (existing.status === 'ACCEPTED') {
      return jsonError('Accepted proposals cannot be revoked.', 422)
    }
    const updated = await db.proposal.update({
      where: { id },
      data: { status: 'REVOKED', revokedAt: new Date() },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    })
    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'PROPOSAL_REVOKED', 'Proposal', id, `Revoked proposal ${existing.reference}`)
    const { tokenHash: _th, ...safe } = updated
    void _th
    return json({ proposal: safe })
  }

  if (data.action === 'decline') {
    if (existing.status === 'ACCEPTED') return jsonError('Accepted proposals cannot be declined.', 422)
    const updated = await db.proposal.update({
      where: { id },
      data: { status: 'DECLINED', revokedAt: new Date() },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    })
    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'PROPOSAL_DECLINED', 'Proposal', id, `Marked proposal ${existing.reference} declined`)
    const { tokenHash: _th, ...safe } = updated
    void _th
    return json({ proposal: safe })
  }

  // newVersion — immutable versioning: preserve old proposal, invalidate its link, clone into fresh DRAFT
  if (existing.status === 'ACCEPTED') {
    return jsonError('Cannot supersede an already accepted proposal.', 422)
  }
  const rootId = existing.rootProposalId ?? existing.id
  const nextVersion = existing.version + 1
  const baseRef = existing.reference.replace(/-v\d+$/, '')
  const newRef = `${baseRef}-v${nextVersion}`

  const cloned = await db.$transaction(async (tx) => {
    await tx.proposal.update({
      where: { id: existing.id },
      data: { status: 'SUPERSEDED', revokedAt: new Date() },
    })
    return tx.proposal.create({
      data: {
        reference: newRef,
        version: nextVersion,
        rootProposalId: rootId,
        enquiryId: existing.enquiryId,
        clientId: existing.clientId,
        createdById: user.userId,
        managerId: existing.managerId ?? user.userId,
        tokenHash: hashShareToken(generateShareToken()),
        status: 'DRAFT',
        title: existing.title,
        clientName: existing.clientName,
        clientEmail: existing.clientEmail,
        clientPhone: existing.clientPhone,
        companyName: existing.companyName,
        market: existing.market,
        currency: existing.currency,
        oneTimeSubtotal: existing.oneTimeSubtotal,
        recurringSubtotal: existing.recurringSubtotal,
        discountAmount: existing.discountAmount,
        taxEnabled: existing.taxEnabled,
        taxLabel: existing.taxLabel,
        taxRate: existing.taxRate,
        taxAmount: existing.taxAmount,
        grandTotal: existing.grandTotal,
        depositPercent: existing.depositPercent,
        depositAmount: existing.depositAmount,
        balanceAmount: existing.balanceAmount,
        scope: existing.scope,
        deliverablesSummary: existing.deliverablesSummary,
        timeline: existing.timeline,
        revisionTerms: existing.revisionTerms,
        paymentTerms: existing.paymentTerms,
        additionalTerms: existing.additionalTerms,
        internalNotes: existing.internalNotes,
        expiryDate: new Date(Date.now() + 14 * 86400_000),
        items: {
          create: existing.items.map(it => ({
            catalogItemId: it.catalogItemId,
            isCustom: it.isCustom,
            name: it.name,
            description: it.description,
            market: it.market,
            currency: it.currency,
            unitPrice: it.unitPrice,
            quantity: it.quantity,
            discount: it.discount,
            unit: it.unit,
            recurring: it.recurring,
            lineSubtotal: it.lineSubtotal,
            lineTotal: it.lineTotal,
            sortOrder: it.sortOrder,
          })),
        },
      },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    })
  })

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'PROPOSAL_NEW_VERSION',
    'Proposal',
    cloned.id,
    `Created v${cloned.version} (${cloned.reference}), superseding ${existing.reference}`,
  )

  const { tokenHash: _th, ...safe } = cloned
  void _th
  return json({ proposal: safe }, 201)
}
