import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, makeReference, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { loadPricingCatalog } from '@/lib/public-pricing-server'
import { generateShareToken, hashShareToken } from '@/lib/share-tokens'
import {
  PROPOSAL_ROLES,
  computeProposalTotals,
  defaultTaxForMarket,
  inferMarketFromEnquiry,
  proposalItemInputSchema,
} from '@/lib/proposals'

const createSchema = z.object({
  enquiryId: z.string().min(1).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  clientName: z.string().trim().min(2).max(140).optional(),
  clientEmail: z.string().trim().email().max(160).nullable().optional().or(z.literal('')),
  clientPhone: z.string().trim().max(40).nullable().optional(),
  companyName: z.string().trim().max(140).nullable().optional(),
  market: z.enum(['IN', 'GB']).optional(),
  taxEnabled: z.boolean().optional(),
  taxLabel: z.string().trim().max(40).nullable().optional(),
  taxRate: z.number().min(0).max(50).optional(),
  depositPercent: z.number().min(0).max(100).default(50),
  discountAmount: z.number().min(0).max(50_000_000).default(0),
  scope: z.string().trim().max(5000).nullable().optional(),
  deliverablesSummary: z.string().trim().max(3000).nullable().optional(),
  timeline: z.string().trim().max(1000).nullable().optional(),
  revisionTerms: z.string().trim().max(1500).nullable().optional(),
  paymentTerms: z.string().trim().max(2000).nullable().optional(),
  additionalTerms: z.string().trim().max(3000).nullable().optional(),
  internalNotes: z.string().trim().max(3000).nullable().optional(),
  expiryDate: z.string().datetime().nullable().optional(),
  items: z.array(proposalItemInputSchema).max(50).default([]),
})

export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (PROPOSAL_ROLES as readonly string[]).includes(r))) {
    return jsonError('You do not have permission to view proposals', 403)
  }

  const url = new URL(req.url)
  const status = url.searchParams.get('status')
  const enquiryId = url.searchParams.get('enquiryId')
  const q = url.searchParams.get('q')?.trim()

  const where = {
    ...(status && status !== 'all' ? { status } : {}),
    ...(enquiryId ? { enquiryId } : {}),
    ...(q
      ? {
          OR: [
            { reference: { contains: q, mode: 'insensitive' as const } },
            { title: { contains: q, mode: 'insensitive' as const } },
            { clientName: { contains: q, mode: 'insensitive' as const } },
            { companyName: { contains: q, mode: 'insensitive' as const } },
            { clientEmail: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  }

  const proposals = await db.proposal.findMany({
    where,
    include: { _count: { select: { items: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  // Strip tokenHash from API output
  const safe = proposals.map(({ tokenHash: _th, ...rest }) => {
    void _th
    return rest
  })
  return json({ proposals: safe })
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (PROPOSAL_ROLES as readonly string[]).includes(r))) {
    return jsonError('Only authorised managers can create proposals', 403)
  }

  const { data, error: vErr } = await parseBody(req, createSchema)
  if (vErr) return vErr

  let enquiry: {
    id: string
    reference: string
    name: string
    email: string | null
    phone: string | null
    companyName: string | null
    service: string
    message: string
    notes: string | null
  } | null = null

  if (data.enquiryId) {
    enquiry = await db.siteEnquiry.findUnique({ where: { id: data.enquiryId } })
    if (!enquiry) return jsonError('Enquiry not found', 404)
  }

  const market: 'IN' | 'GB' =
    data.market ?? (enquiry ? inferMarketFromEnquiry(enquiry.service, enquiry.phone, enquiry.message) : 'GB')
  const currency: 'INR' | 'GBP' = market === 'IN' ? 'INR' : 'GBP'
  const defTax = defaultTaxForMarket(market)

  // Snapshot catalog pricing entries if referenced (never recomputed after creation)
  const catalog = await loadPricingCatalog(true)
  const catalogMap = new Map(
    catalog.categories.flatMap(c => c.items.map(i => [i.id, i])),
  )

  const normalizedItems = data.items.map(item => {
    if (item.catalogItemId && !item.isCustom) {
      const cat = catalogMap.get(item.catalogItemId)
      if (cat) {
        return {
          ...item,
          name: item.name || cat.name,
          description: item.description ?? cat.description,
          unitPrice: item.unitPrice > 0 ? item.unitPrice : market === 'IN' ? cat.priceInr : cat.priceGbp,
          unit: item.unit || cat.unit,
          recurring: cat.recurring,
        }
      }
    }
    return item
  })

  const totals = computeProposalTotals(normalizedItems, {
    market,
    currency,
    taxEnabled: data.taxEnabled ?? false,
    taxRate: data.taxRate ?? defTax.taxRate,
    depositPercent: data.depositPercent ?? 50,
    globalDiscount: data.discountAmount ?? 0,
  })

  const reference = makeReference('PROP')
  const placeholderHash = hashShareToken(generateShareToken())

  const created = await db.proposal.create({
    data: {
      reference,
      version: 1,
      enquiryId: enquiry?.id ?? null,
      createdById: user.userId,
      managerId: user.userId,
      tokenHash: placeholderHash,
      status: 'DRAFT',
      title: data.title || (enquiry ? `${enquiry.service} Proposal` : 'Creative Production Proposal'),
      clientName: data.clientName || enquiry?.name || 'Client',
      clientEmail: (data.clientEmail === '' ? null : data.clientEmail) ?? enquiry?.email ?? null,
      clientPhone: data.clientPhone ?? enquiry?.phone ?? null,
      companyName: data.companyName ?? enquiry?.companyName ?? null,
      market,
      currency,
      oneTimeSubtotal: totals.oneTimeSubtotal,
      recurringSubtotal: totals.recurringSubtotal,
      discountAmount: totals.discountAmount,
      taxEnabled: data.taxEnabled ?? false,
      taxLabel: data.taxLabel ?? defTax.taxLabel,
      taxRate: data.taxRate ?? defTax.taxRate,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      depositPercent: totals.depositPercent,
      depositAmount: totals.depositAmount,
      balanceAmount: totals.balanceAmount,
      scope: data.scope ?? enquiry?.message ?? null,
      deliverablesSummary: data.deliverablesSummary ?? null,
      timeline: data.timeline ?? 'Timeline confirmed on kickoff after deposit receipt.',
      revisionTerms: data.revisionTerms ?? 'Includes up to two structured rounds of revisions per approved deliverable.',
      paymentTerms:
        data.paymentTerms ??
        `${totals.depositPercent}% deposit due to initiate production. Remaining balance due prior to final master delivery.`,
      additionalTerms:
        data.additionalTerms ??
        'All prices reflect the agreed scope above. Additional expenses such as travel, location hire, talent, premium assets, domain registration or third-party licences are quoted separately where applicable.',
      internalNotes: data.internalNotes ?? enquiry?.notes ?? null,
      expiryDate: data.expiryDate ? new Date(data.expiryDate) : new Date(Date.now() + 14 * 86400_000),
      items: {
        create: totals.items.map(it => ({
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
      },
    },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  })

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'PROPOSAL_CREATED',
    'Proposal',
    created.id,
    `Created draft proposal ${created.reference} for ${created.clientName} (${created.currency} ${created.grandTotal})`,
  )

  const { tokenHash: _th, ...safe } = created
  void _th
  return json({ proposal: safe }, 201)
}
