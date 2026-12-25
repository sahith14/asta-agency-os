import type { Metadata } from 'next'
import { site } from '@/lib/site-content'
import { loadPricingCatalog } from '@/lib/public-pricing-server'
import { DivisionDetail } from '@/components/site/division-detail'

export const metadata: Metadata = {
  title: 'Website & Digital Services',
  description: 'Business websites, custom web apps and portals, e-commerce, booking systems, redesigns, hosting and maintenance — designed, built and supported by one team.',
  alternates: { canonical: '/services/web-development' },
}

export const dynamic = 'force-dynamic'

export default async function WebDevelopmentPage() {
  const catalog = await loadPricingCatalog(false)
  const category = catalog.categories.find(c => c.slug === 'web-development')
  return <DivisionDetail division={site.divisions[0]} pricingCategory={category} pricingDisclaimer={catalog.disclaimer} />
}
