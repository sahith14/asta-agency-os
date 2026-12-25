'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * CURRENCY — user-selectable display currency (Pound £ / Rupee ₹)
 * ─────────────────────────────────────────────────────────────────────────────
 * · A per-browser display preference, stored in localStorage and chosen with
 *   the £/₹ toggle in the staff app / client portal header.
 * · Every money figure formatted with fmtMoney() follows it instantly (a full
 *   page refresh on toggle guarantees every figure re-renders).
 * · This is a FORMAT choice — amounts keep their stored value; no fake
 *   exchange-rate conversion is ever invented.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type CurrencyCode = 'GBP' | 'INR'

export interface CurrencyMeta {
  code: CurrencyCode
  /** Currency symbol used in compact labels ("Amount (£)"). */
  symbol: string
  /** BCP-47 locale driving digit grouping (₹1,20,000 vs £120,000). */
  locale: string
  label: string
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  GBP: { code: 'GBP', symbol: '£', locale: 'en-GB', label: 'Pound' },
  INR: { code: 'INR', symbol: '₹', locale: 'en-IN', label: 'Rupee' },
}

export const CURRENCY_OPTIONS: CurrencyMeta[] = [CURRENCIES.GBP, CURRENCIES.INR]

const STORAGE_KEY = 'agencyos_currency'

/** Read the selected currency (default £ — the agency's billing currency). */
export function getCurrency(): CurrencyCode {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'GBP' || v === 'INR') return v
  } catch {
    // storage unavailable — default
  }
  return 'GBP'
}

/** Save the selection; the caller refreshes so all figures re-render. */
export function setCurrency(code: CurrencyCode): void {
  try {
    localStorage.setItem(STORAGE_KEY, code)
  } catch {
    // storage unavailable — selection lasts only for this page view
  }
}

/** Symbol of the selected currency, for compact form labels: `Amount (${symbol()})`. */
export function currencySymbol(): string {
  return CURRENCIES[getCurrency()].symbol
}

/** Format a money value in the selected currency and its native grouping. */
export function formatMoney(v?: number | null): string {
  if (v === null || v === undefined) return '—'
  const meta = CURRENCIES[getCurrency()]
  return new Intl.NumberFormat(meta.locale, { style: 'currency', currency: meta.code }).format(v)
}
