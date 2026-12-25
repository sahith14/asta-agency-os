import type { Metadata } from 'next'
import { loadPricingCatalog } from '@/lib/public-pricing-server'
import { PricingCatalogView } from '@/components/site/pricing/pricing-ui'

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Transparent starting-from pricing for Video Production, Photography, Website Development, Graphic Design & Branding, and Content Strategy — India (INR) and United Kingdom (GBP).',
  alternates: { canonical: '/pricing' },
}

export const dynamic = 'force-dynamic'

export default async function PricingPage() {
  const catalog = await loadPricingCatalog(false)
  return (
    <div className="site-mono">
      <PricingCatalogView catalog={catalog} />
    </div>
  )
}
