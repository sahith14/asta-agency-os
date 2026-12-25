import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { loadPricingCatalog } from '@/lib/public-pricing-server'
import { CategoryStartingPrices } from '@/components/site/pricing/pricing-ui'

export const metadata: Metadata = {
  title: 'Content Strategy & Creative Planning Pricing',
  description: 'Creative strategy consultations, 30-day content strategies, monthly calendars, brand messaging and creative direction.',
  alternates: { canonical: '/services/content-strategy' },
}

export const dynamic = 'force-dynamic'

export default async function ContentStrategyPage() {
  const catalog = await loadPricingCatalog(false)
  const category = catalog.categories.find(c => c.slug === 'content-strategy')

  return (
    <div className="site-mono bg-white text-black">
      <section className="border-b border-white/10 bg-black pt-28 text-white">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Services — Creative Planning
          </p>
          <h1 className="mt-5 font-dharma text-[clamp(2.8rem,6.5vw,5.5rem)] leading-[0.94]">
            CONTENT STRATEGY &amp; <span className="ultra-stroke-w">PLANNING.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-pretty text-base leading-[1.8] text-white/65">
            Clear creative direction, content calendars and messaging so every shoot, design and website works together with intent.
          </p>
          <div className="mt-8">
            <Link
              href="/contact?service=Content+strategy+%26+creative+planning"
              className="inline-flex min-h-12 items-center gap-2.5 bg-white px-7 text-[0.76rem] font-semibold uppercase tracking-[0.16em] text-black transition-colors hover:bg-white/85"
            >
              Discuss your strategy brief
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
      {category && <CategoryStartingPrices category={category} disclaimer={catalog.disclaimer} variant="light" />}
    </div>
  )
}
