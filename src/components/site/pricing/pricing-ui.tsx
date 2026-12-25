'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Globe, X } from 'lucide-react'
import {
  categoryLowestPrice,
  formatRegionalAmount,
  unitSuffix,
  type MarketCode,
  type PricingCatalog,
  type PricingCategory,
  type PricingItem,
} from '@/lib/public-pricing'
import { useMarket } from './market-store'
import { cn } from '@/lib/utils'

/**
 * Elegant monochrome India (INR) / United Kingdom (GBP) selector.
 * Never forces region changes — only offers a quiet one-click suggestion chip.
 */
export function MarketSelector({
  variant = 'light',
  className,
  showSuggestion = true,
}: {
  variant?: 'light' | 'dark'
  className?: string
  showSuggestion?: boolean
}) {
  const { market, suggestedMarket, setMarket, detectSuggestion, dismissSuggestion } = useMarket()

  useEffect(() => {
    detectSuggestion()
  }, [detectSuggestion])

  const isLight = variant === 'light'

  return (
    <div className={cn('flex flex-col items-start gap-2 sm:items-end', className)}>
      <div
        role="group"
        aria-label="Select regional pricing market"
        className={cn(
          'inline-flex items-center border p-0.5',
          isLight ? 'border-black/25 bg-white' : 'border-white/25 bg-black',
        )}
      >
        {([
          { code: 'IN' as MarketCode, label: 'India · INR (₹)' },
          { code: 'GB' as MarketCode, label: 'UK · GBP (£)' },
        ]).map(opt => {
          const active = market === opt.code
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => setMarket(opt.code)}
              aria-pressed={active}
              data-testid={`market-btn-${opt.code}`}
              className={cn(
                'min-h-9 px-3.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] transition-colors duration-200',
                active
                  ? isLight ? 'bg-black text-white' : 'bg-white text-black'
                  : isLight ? 'text-black/60 hover:text-black' : 'text-white/60 hover:text-white',
              )}
            >
              {opt.label}
            </button>
          )
        })}
      </div>

      {showSuggestion && suggestedMarket && suggestedMarket !== market && (
        <div
          className={cn(
            'inline-flex items-center gap-2 border px-2.5 py-1 text-[0.68rem]',
            isLight
              ? 'border-black/15 bg-black/[0.03] text-black/75'
              : 'border-white/15 bg-white/[0.04] text-white/75',
          )}
        >
          <Globe className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>
            Viewing {market === 'IN' ? 'India (INR)' : 'UK (GBP)'}.{' '}
            <button
              type="button"
              onClick={() => setMarket(suggestedMarket)}
              className="font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Switch to {suggestedMarket === 'IN' ? 'India (INR)' : 'United Kingdom (GBP)'}
            </button>
          </span>
          <button
            type="button"
            onClick={dismissSuggestion}
            aria-label="Dismiss region suggestion"
            className="opacity-60 hover:opacity-100"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}

export function StartingFromAmount({
  item,
  market,
  variant = 'light',
  align = 'right',
}: {
  item: Pick<PricingItem, 'priceInr' | 'priceGbp' | 'unit' | 'recurring' | 'available'>
  market: MarketCode
  variant?: 'light' | 'dark'
  align?: 'left' | 'right'
}) {
  const isLight = variant === 'light'
  const amount = market === 'IN' ? item.priceInr : item.priceGbp
  const suffix = unitSuffix(item.unit)

  if (!item.available) {
    return (
      <div className={cn('shrink-0', align === 'right' ? 'text-left sm:text-right' : 'text-left')}>
        <p className={cn('font-mono text-[0.72rem] uppercase tracking-[0.12em]', isLight ? 'text-black/45' : 'text-white/45')}>
          Currently unavailable
        </p>
      </div>
    )
  }

  return (
    <div className={cn('shrink-0', align === 'right' ? 'text-left sm:text-right' : 'text-left')}>
      <p className={cn('text-[0.62rem] font-semibold uppercase tracking-[0.16em]', isLight ? 'text-black/50' : 'text-white/50')}>
        Starting from
      </p>
      <p className={cn('mt-0.5 whitespace-nowrap font-mono text-[1rem] font-bold tracking-[-0.01em] sm:text-[1.08rem]', isLight ? 'text-black' : 'text-white')}>
        {formatRegionalAmount(amount, market)}
        {suffix && (
          <span className={cn('font-normal text-[0.78rem]', isLight ? 'text-black/65' : 'text-white/65')}>
            {suffix}
          </span>
        )}
      </p>
      <p className={cn('mt-0.5 text-[0.62rem] uppercase tracking-[0.14em]', isLight ? 'text-black/45' : 'text-white/45')}>
        {item.recurring ? 'Recurring' : item.unit === 'project' ? 'One-time estimate' : `Per ${item.unit}`}
      </p>
    </div>
  )
}

export function PricingDisclaimer({
  text,
  variant = 'light',
  className,
}: {
  text: string
  variant?: 'light' | 'dark'
  className?: string
}) {
  return (
    <div
      className={cn(
        'border-t pt-6 text-xs leading-[1.75]',
        variant === 'light' ? 'border-black/15 text-black/55' : 'border-white/15 text-white/55',
        className,
      )}
    >
      <p>{text}</p>
      <p className={cn('mt-2', variant === 'light' ? 'text-black/45' : 'text-white/45')}>
        Note: Website hosting and maintenance are billed as recurring monthly charges and are separate from one-time website development costs.
      </p>
    </div>
  )
}

export function enquireHref(service: string, market: MarketCode, itemId?: string): string {
  const qs = new URLSearchParams({ service, market })
  if (itemId) qs.set('item', itemId)
  return `/contact?${qs.toString()}`
}

/** Full monochrome white-surface pricing catalogue for /pricing. */
export function PricingCatalogView({ catalog }: { catalog: PricingCatalog }) {
  const { market } = useMarket()

  return (
    <div className="bg-white text-black">
      {/* Masthead */}
      <section className="border-b border-black/15 bg-black pt-28 text-white">
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="mono-label flex items-center gap-3 text-white/55">
                <span aria-hidden="true" className="mono-hairline h-px w-12" />
                Starting-from pricing
              </p>
              <h1 className="mt-5 font-dharma text-[clamp(3rem,7vw,6.2rem)] leading-[0.92]">
                CLEAR, HONEST <span className="ultra-stroke-w">ESTIMATES.</span>
              </h1>
              <p className="mt-6 max-w-2xl text-pretty text-base leading-[1.75] text-white/65">
                Independent regional starting prices for India (INR) and the United Kingdom (GBP).
                Every figure below is a starting estimate tailored after we scope your deliverables.
              </p>
            </div>
            <MarketSelector variant="dark" />
          </div>

          <nav aria-label="Pricing categories" className="mt-10 flex flex-wrap gap-2">
            {catalog.categories.map((cat, i) => (
              <a
                key={cat.id}
                href={`#${cat.slug}`}
                className="mono-label inline-flex min-h-9 items-center gap-2 border border-white/20 px-3.5 text-white/75 transition-colors hover:border-white hover:text-white"
              >
                <span className="text-white/40">{String(i + 1).padStart(2, '0')}</span>
                {cat.shortName}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {/* Primary white surface with generous spacing */}
      <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24 space-y-24">
        {catalog.categories.map((cat, ci) => {
          const lowest = categoryLowestPrice(cat, market)
          return (
            <section
              key={cat.id}
              id={cat.slug}
              aria-labelledby={`cat-${cat.slug}`}
              className="scroll-mt-28"
            >
              <header className="flex flex-col gap-4 border-b-2 border-black pb-6 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="mono-label flex items-center gap-3 text-black/55">
                    <span aria-hidden="true" className="block h-px w-10 bg-black/40" />
                    {`0${ci + 1} — ${cat.shortName}`}
                  </p>
                  <h2 id={`cat-${cat.slug}`} className="mt-3 font-dharma text-[clamp(2.4rem,5vw,4.5rem)] leading-[0.95] text-black">
                    {cat.name.toUpperCase()}
                  </h2>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-black/60 sm:text-base">
                    {cat.description}
                  </p>
                </div>
                <div className="flex flex-col items-start gap-2 md:items-end">
                  {lowest && (
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-black/55">
                      Starting from <span className="font-mono font-bold text-black">{lowest.formatted}</span>
                    </p>
                  )}
                  <Link
                    href={cat.href}
                    className="mono-label inline-flex items-center gap-1.5 text-black/60 underline underline-offset-4 hover:text-black"
                  >
                    Explore {cat.shortName}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </header>

              <ul className="divide-y divide-black/15 border-b border-black/15">
                {cat.items.map(item => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-5 py-7 transition-colors hover:bg-black/[0.015] sm:flex-row sm:items-center sm:justify-between sm:gap-8"
                  >
                    <div className="min-w-0 max-w-2xl">
                      <h3 className="text-base font-semibold text-black sm:text-lg">{item.name}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-black/60">{item.description}</p>
                    </div>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
                      <StartingFromAmount item={item} market={market} variant="light" align="right" />
                      {item.available && (
                        <Link
                          href={enquireHref(item.enquiryService, market, item.id)}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 border border-black bg-white px-5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-black transition-colors hover:bg-black hover:text-white"
                        >
                          Discuss your project
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}

        <PricingDisclaimer text={catalog.disclaimer} variant="light" />
      </div>
    </div>
  )
}

/** Compact sub-service pricing section for individual service pages. */
export function CategoryStartingPrices({
  category,
  disclaimer,
  variant = 'light',
}: {
  category: PricingCategory
  disclaimer: string
  variant?: 'light' | 'dark'
}) {
  const { market } = useMarket()
  const isLight = variant === 'light'

  return (
    <section
      id="pricing"
      aria-labelledby={`svc-pricing-${category.slug}`}
      className={cn(
        'scroll-mt-24 border-y',
        isLight ? 'border-black/15 bg-white text-black' : 'border-white/15 bg-black text-white',
      )}
    >
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className={cn('mono-label flex items-center gap-3', isLight ? 'text-black/55' : 'text-white/55')}>
              <span aria-hidden="true" className={cn('h-px w-10', isLight ? 'bg-black/40' : 'bg-white/40')} />
              Starting-from pricing
            </p>
            <h2
              id={`svc-pricing-${category.slug}`}
              className="mt-4 font-dharma text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[0.95]"
            >
              {category.name.toUpperCase()}
            </h2>
            <p className={cn('mt-3 max-w-2xl text-sm leading-relaxed', isLight ? 'text-black/60' : 'text-white/60')}>
              {category.tagline}
            </p>
          </div>
          <MarketSelector variant={variant} />
        </div>

        <ul className={cn('mt-10 divide-y border-t-2 border-b', isLight ? 'divide-black/15 border-black' : 'divide-white/15 border-white')}>
          {category.items.map(item => (
            <li key={item.id} className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
              <div className="min-w-0 max-w-xl">
                <h3 className="text-[0.95rem] font-semibold">{item.name}</h3>
                <p className={cn('mt-1 text-sm leading-relaxed', isLight ? 'text-black/60' : 'text-white/55')}>
                  {item.description}
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
                <StartingFromAmount item={item} market={market} variant={variant} align="right" />
                {item.available && (
                  <Link
                    href={enquireHref(item.enquiryService, market, item.id)}
                    className={cn(
                      'inline-flex min-h-10 shrink-0 items-center justify-center gap-2 border px-4 text-[0.68rem] font-semibold uppercase tracking-[0.14em] transition-colors',
                      isLight
                        ? 'border-black bg-white text-black hover:bg-black hover:text-white'
                        : 'border-white/30 bg-black text-white hover:border-white hover:bg-white hover:text-black',
                    )}
                  >
                    Discuss your project
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/pricing"
            className={cn('mono-label inline-flex items-center gap-1.5 underline underline-offset-4', isLight ? 'text-black/70 hover:text-black' : 'text-white/70 hover:text-white')}
          >
            View full pricing across all 5 categories
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <PricingDisclaimer text={disclaimer} variant={variant} className="mt-6" />
      </div>
    </section>
  )
}

/** Category-level starting-from overview grid for /services. */
export function ServicesOverviewPricing({ catalog }: { catalog: PricingCatalog }) {
  const { market } = useMarket()

  return (
    <section className="border-t border-black/15 bg-white text-black" aria-labelledby="services-pricing-overview">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mono-label flex items-center gap-3 text-black/55">
              <span aria-hidden="true" className="block h-px w-10 bg-black/40" />
              Starting-from pricing
            </p>
            <h2 id="services-pricing-overview" className="mt-4 font-dharma text-[clamp(2.4rem,5vw,4.2rem)] leading-[0.95]">
              ALL 5 SERVICE CATEGORIES.
            </h2>
          </div>
          <MarketSelector variant="light" />
        </div>

        <div className="mt-12 grid gap-px border border-black/15 bg-black/15 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.categories.map((cat, idx) => {
            const lowest = categoryLowestPrice(cat, market)
            return (
              <article key={cat.id} className="flex flex-col justify-between bg-white p-7">
                <div>
                  <span className="mono-label text-black/45">{String(idx + 1).padStart(2, '0')}</span>
                  <h3 className="mt-4 text-lg font-semibold text-black">{cat.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-black/60">{cat.tagline}</p>
                </div>
                <div className="mt-8 border-t border-black/10 pt-5">
                  {lowest && (
                    <>
                      <p className="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-black/50">
                        Starting from
                      </p>
                      <p className="mt-0.5 font-mono text-xl font-bold text-black">{lowest.formatted}</p>
                    </>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <Link
                      href={`/pricing#${cat.slug}`}
                      className="inline-flex items-center gap-1.5 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-black underline underline-offset-4 hover:opacity-75"
                    >
                      View prices <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <Link
                      href={cat.href}
                      className="text-[0.72rem] uppercase tracking-[0.14em] text-black/55 hover:text-black"
                    >
                      Details
                    </Link>
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        <PricingDisclaimer text={catalog.disclaimer} variant="light" className="mt-8" />
      </div>
    </section>
  )
}

/** Clean, uncluttered homepage pricing preview inside UltraServices (#packages). */
export function HomePricingPreview({ catalog }: { catalog: PricingCatalog }) {
  const { market } = useMarket()

  return (
    <div id="packages" className="mt-20 scroll-mt-28 lg:mt-24">
      <div className="flex flex-col gap-6 border-t-2 border-black pt-10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h3 className="font-dharma text-[clamp(2rem,4vw,3.5rem)] leading-none text-black">
            STARTING-FROM PRICING<span className="text-black/30">.</span>
          </h3>
          <p className="mt-3 max-w-xl text-pretty text-xs leading-relaxed text-black/60 sm:text-sm">
            Independent regional estimates across all five ASTA creative production categories.
          </p>
        </div>
        <MarketSelector variant="light" />
      </div>

      <div className="mt-10 grid gap-px border border-black/15 bg-black/15 sm:grid-cols-2 lg:grid-cols-5">
        {catalog.categories.map((cat, ci) => {
          const lowest = categoryLowestPrice(cat, market)
          return (
            <div key={cat.id} className="flex flex-col justify-between bg-white p-6">
              <div>
                <p className="mono-label text-black/45">{`0${ci + 1}`}</p>
                <h4 className="mt-3 text-[0.95rem] font-semibold leading-snug text-black">{cat.shortName}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-black/55">{cat.items.length} starting tiers</p>
              </div>
              <div className="mt-6 border-t border-black/10 pt-4">
                {lowest && (
                  <>
                    <p className="text-[0.6rem] font-semibold uppercase tracking-[0.16em] text-black/50">
                      Starting from
                    </p>
                    <p className="mt-0.5 font-mono text-[1rem] font-bold text-black">{lowest.formatted}</p>
                  </>
                )}
                <Link
                  href={`/pricing#${cat.slug}`}
                  className="mt-3 inline-flex items-center gap-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-black underline underline-offset-4 hover:opacity-75"
                >
                  See list
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/pricing"
          data-testid="home-full-pricing-link"
          className="inline-flex min-h-12 items-center gap-2.5 border border-black bg-black px-7 text-[0.74rem] font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-white hover:text-black"
        >
          View complete pricing list
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <PricingDisclaimer text={catalog.disclaimer} variant="light" className="mt-8" />
    </div>
  )
}
