import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { loadPricingCatalog } from '@/lib/public-pricing-server'
import { CategoryStartingPrices } from '@/components/site/pricing/pricing-ui'

export const metadata: Metadata = {
  title: 'Photography Services & Pricing',
  description: 'Product, food, corporate/brand, headshot and interior photography with transparent starting-from pricing in INR and GBP.',
  alternates: { canonical: '/services/photography' },
}

export const dynamic = 'force-dynamic'

export default async function PhotographyPage() {
  const catalog = await loadPricingCatalog(false)
  const category = catalog.categories.find(c => c.slug === 'photography')

  return (
    <div className="site-mono bg-white text-black">
      <section className="border-b border-white/10 bg-black pt-28 text-white">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Services — Photography
          </p>
          <h1 className="mt-5 font-dharma text-[clamp(2.8rem,6.5vw,5.5rem)] leading-[0.94]">
            PHOTOGRAPHY<span className="ultra-stroke-w">.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-pretty text-base leading-[1.8] text-white/65">
            Clean commercial photography styled and retouched for websites, menus, e-commerce stores and brand libraries.
          </p>
          <div className="mt-8">
            <Link
              href="/contact?service=Photography+%E2%80%94+product+session"
              className="inline-flex min-h-12 items-center gap-2.5 bg-white px-7 text-[0.76rem] font-semibold uppercase tracking-[0.16em] text-black transition-colors hover:bg-white/85"
            >
              Discuss your photography brief
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
      {category && <CategoryStartingPrices category={category} disclaimer={catalog.disclaimer} variant="light" />}
    </div>
  )
}
