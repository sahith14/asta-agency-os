'use client'

/**
 * Currency toggle — £ / ₹ switch for the staff app and client portal header.
 * Selecting a currency stores the preference and refreshes the page so every
 * money figure (fmtMoney) re-renders in the chosen currency. Pure display
 * preference — stored amounts are never converted.
 */
import { useState } from 'react'
import { CURRENCY_OPTIONS, getCurrency, setCurrency, type CurrencyCode } from '@/lib/currency'
import { cn } from '@/lib/utils'

export function CurrencyToggle({ className }: { className?: string }) {
  const [current, setCurrent] = useState<CurrencyCode>(() => getCurrency())

  function pick(code: CurrencyCode) {
    if (code === current) return
    setCurrency(code)
    setCurrent(code)
    // Full refresh — every formatted amount on the page follows the new currency.
    window.location.reload()
  }

  return (
    <div
      role="radiogroup"
      aria-label="Display currency"
      title="Display currency — affects how amounts are shown"
      className={cn('inline-flex h-9 items-center rounded-md border bg-muted/40 p-0.5', className)}
    >
      {CURRENCY_OPTIONS.map(c => (
        <button
          key={c.code}
          type="button"
          role="radio"
          aria-checked={current === c.code}
          aria-label={`${c.label} (${c.symbol})`}
          onClick={() => pick(c.code)}
          className={cn(
            'inline-flex h-8 min-w-9 items-center justify-center rounded-sm px-2 text-sm font-semibold transition-colors',
            current === c.code
              ? 'bg-background text-foreground shadow-sm border'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {c.symbol}
        </button>
      ))}
    </div>
  )
}
