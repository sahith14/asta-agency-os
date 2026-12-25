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

export interface ClientCalcItem {
  unitPrice: number
  quantity: number
  discount: number
  recurring: boolean
}

export function calcTotalsClient(
  items: ClientCalcItem[],
  opts: { taxEnabled: boolean; taxRate: number; depositPercent: number; globalDiscount: number },
) {
  let oneTimeSubtotal = 0
  let recurringSubtotal = 0
  for (const it of items) {
    const sub = roundMoney((it.unitPrice || 0) * (it.quantity || 0))
    const disc = Math.min(roundMoney(it.discount || 0), sub)
    const tot = roundMoney(Math.max(0, sub - disc))
    if (it.recurring) recurringSubtotal = roundMoney(recurringSubtotal + tot)
    else oneTimeSubtotal = roundMoney(oneTimeSubtotal + tot)
  }
  const maxDisc = oneTimeSubtotal > 0 ? oneTimeSubtotal : recurringSubtotal
  const discountAmount = Math.min(roundMoney(Math.max(0, opts.globalDiscount || 0)), maxDisc)
  const basis: 'one_time' | 'recurring_first_month' = oneTimeSubtotal > 0 ? 'one_time' : 'recurring_first_month'
  const base = basis === 'one_time'
    ? roundMoney(Math.max(0, oneTimeSubtotal - discountAmount))
    : roundMoney(Math.max(0, recurringSubtotal - discountAmount))
  const rate = opts.taxEnabled ? Math.min(50, Math.max(0, opts.taxRate || 0)) : 0
  const taxAmount = opts.taxEnabled ? roundMoney(base * (rate / 100)) : 0
  const grandTotal = roundMoney(base + taxAmount)
  const pct = Math.min(100, Math.max(0, opts.depositPercent || 0))
  const depositAmount = roundMoney(grandTotal * (pct / 100))
  const balanceAmount = roundMoney(Math.max(0, grandTotal - depositAmount))
  return { oneTimeSubtotal, recurringSubtotal, discountAmount, taxAmount, grandTotal, depositAmount, balanceAmount, basis }
}
