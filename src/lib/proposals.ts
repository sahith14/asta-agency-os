import { createHash } from 'crypto'
import { z } from 'zod'

export const PROPOSAL_ROLES = [
  'OWNER',
  'AGENCY_ADMIN',
  'OPERATIONS_MANAGER',
  'ACCOUNT_MANAGER',
  'CLIENT_MANAGER',
  'PROJECT_MANAGER',
  'CLIENT_SUCCESS_MANAGER',
] as const

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function formatProposalMoney(amount: number, currency: string): string {
  const cur = currency === 'INR' ? 'INR' : 'GBP'
  const locale = cur === 'INR' ? 'en-IN' : 'en-GB'
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: cur,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${cur === 'INR' ? '₹' : '£'}${roundMoney(amount).toFixed(2)}`
  }
}

export const proposalItemInputSchema = z.object({
  catalogItemId: z.string().max(80).nullable().optional(),
  isCustom: z.boolean().default(false),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).nullable().optional(),
  unitPrice: z.number().min(0).max(50_000_000),
  quantity: z.number().min(0.01).max(1000).default(1),
  discount: z.number().min(0).max(50_000_000).default(0),
  unit: z.string().trim().min(1).max(40).default('project'),
  recurring: z.boolean().default(false),
})

export type ProposalItemInput = z.infer<typeof proposalItemInputSchema>

export interface ComputedProposalItem extends ProposalItemInput {
  market: string
  currency: string
  lineSubtotal: number
  lineTotal: number
  sortOrder: number
}

export interface ComputedProposalTotals {
  items: ComputedProposalItem[]
  oneTimeSubtotal: number
  recurringSubtotal: number
  discountAmount: number
  taxBase: number
  taxAmount: number
  recurringTaxAmount: number
  grandTotal: number
  depositPercent: number
  depositAmount: number
  balanceAmount: number
  basis: 'one_time' | 'recurring_first_month'
}

/**
 * Minor-unit safe commercial calculator.
 * Keeps ONE-TIME charges and MONTHLY RECURRING retainers strictly separated.
 * Never multiplies recurring fees into a fake lifetime sum.
 */
export function computeProposalTotals(
  rawItems: ProposalItemInput[],
  opts: {
    market: 'IN' | 'GB'
    currency: 'INR' | 'GBP'
    taxEnabled: boolean
    taxRate: number
    depositPercent: number
    globalDiscount?: number
  },
): ComputedProposalTotals {
  let oneTimeSubtotal = 0
  let recurringSubtotal = 0

  const items: ComputedProposalItem[] = rawItems.map((it, idx) => {
    const lineSubtotal = roundMoney(it.unitPrice * it.quantity)
    const clampedDiscount = Math.min(roundMoney(it.discount || 0), lineSubtotal)
    const lineTotal = roundMoney(Math.max(0, lineSubtotal - clampedDiscount))
    if (it.recurring) {
      recurringSubtotal = roundMoney(recurringSubtotal + lineTotal)
    } else {
      oneTimeSubtotal = roundMoney(oneTimeSubtotal + lineTotal)
    }
    return {
      ...it,
      discount: clampedDiscount,
      market: opts.market,
      currency: opts.currency,
      lineSubtotal,
      lineTotal,
      sortOrder: idx,
    }
  })

  const maxGlobalDiscount = oneTimeSubtotal > 0 ? oneTimeSubtotal : recurringSubtotal
  const discountAmount = Math.min(roundMoney(Math.max(0, opts.globalDiscount ?? 0)), maxGlobalDiscount)

  const basis: 'one_time' | 'recurring_first_month' =
    oneTimeSubtotal > 0 ? 'one_time' : 'recurring_first_month'

  const taxBase = basis === 'one_time'
    ? roundMoney(Math.max(0, oneTimeSubtotal - discountAmount))
    : roundMoney(Math.max(0, recurringSubtotal - discountAmount))

  const rate = opts.taxEnabled ? Math.min(50, Math.max(0, opts.taxRate)) : 0
  const taxAmount = opts.taxEnabled ? roundMoney(taxBase * (rate / 100)) : 0
  const recurringTaxAmount = opts.taxEnabled && basis === 'one_time'
    ? roundMoney(recurringSubtotal * (rate / 100))
    : taxAmount

  const grandTotal = roundMoney(taxBase + taxAmount)
  const depositPercent = Math.min(100, Math.max(0, opts.depositPercent))
  const depositAmount = roundMoney(grandTotal * (depositPercent / 100))
  const balanceAmount = roundMoney(Math.max(0, grandTotal - depositAmount))

  return {
    items,
    oneTimeSubtotal,
    recurringSubtotal,
    discountAmount,
    taxBase,
    taxAmount,
    recurringTaxAmount,
    grandTotal,
    depositPercent,
    depositAmount,
    balanceAmount,
    basis,
  }
}

export function buildAcceptedSnapshotHash(payload: {
  id: string
  reference: string
  version: number
  market: string
  currency: string
  oneTimeSubtotal: number
  recurringSubtotal: number
  discountAmount: number
  taxEnabled: boolean
  taxLabel: string | null
  taxRate: number
  taxAmount: number
  grandTotal: number
  depositPercent: number
  depositAmount: number
  items: Array<{ name: string; unitPrice: number; quantity: number; discount: number; unit: string; recurring: boolean; lineTotal: number }>
}): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex')
}

export function defaultTaxForMarket(market: 'IN' | 'GB'): { taxLabel: string; taxRate: number } {
  return market === 'IN'
    ? { taxLabel: 'GST', taxRate: 18 }
    : { taxLabel: 'VAT', taxRate: 20 }
}

export function inferMarketFromEnquiry(service?: string | null, phone?: string | null, message?: string | null): 'IN' | 'GB' {
  const combined = `${service ?? ''} ${phone ?? ''} ${message ?? ''}`
  if (/\bIN\b|INR|₹|\+91\b|india|hyderabad|mumbai|delhi|bengaluru|bangalore|chennai|pune/i.test(combined)) {
    return 'IN'
  }
  return 'GB'
}

export function deriveProjectType(
  items: Array<{ name: string; catalogItemId?: string | null }>,
  title: string,
): 'VIDEO_PRODUCTION' | 'WEBSITE' {
  let webScore = 0
  let videoScore = 0
  for (const it of items) {
    const id = (it.catalogItemId ?? '').toLowerCase()
    const name = it.name.toLowerCase()
    if (id.startsWith('web-') || /website|landing page|e-commerce|ecommerce|web app|hosting|maintenance/.test(name)) {
      webScore += 2
    } else if (id.startsWith('vid-') || id.startsWith('photo-') || /video|reel|film|shoot|youtube|photography|headshot/.test(name)) {
      videoScore += 2
    }
  }
  if (webScore > videoScore) return 'WEBSITE'
  if (videoScore > webScore) return 'VIDEO_PRODUCTION'
  return /website|web app|landing page|e-commerce/i.test(title) ? 'WEBSITE' : 'VIDEO_PRODUCTION'
}

export function derivePlannedDeliverables(items: Array<{ name: string; quantity: number; catalogItemId?: string | null }>): string[] {
  const titles: string[] = []
  for (const it of items) {
    const qty = Math.max(1, Math.round(it.quantity))
    const lower = it.name.toLowerCase()
    const monthMatch = /(\d+)\s*videos?\s*per\s*month/i.exec(it.name)
    if (monthMatch) {
      const count = Math.min(24, Number(monthMatch[1]) * qty)
      for (let i = 1; i <= count; i++) titles.push(`Video ${String(i).padStart(2, '0')} — Planned Reel`)
      continue
    }
    if (/reel|video|film|youtube/i.test(lower)) {
      const count = Math.min(12, qty)
      for (let i = 1; i <= count; i++) {
        titles.push(count > 1 ? `${it.name} #${i}` : it.name)
      }
      continue
    }
    if (/photo|headshot/i.test(lower)) {
      titles.push(it.name)
    }
  }
  if (titles.length === 0) titles.push('Deliverable 01 — Planned Scope Item')
  return titles.slice(0, 30)
}
