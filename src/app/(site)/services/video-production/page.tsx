import type { Metadata } from 'next'
import { site } from '@/lib/site-content'
import { loadPricingCatalog } from '@/lib/public-pricing-server'
import { DivisionDetail } from '@/components/site/division-detail'

export const metadata: Metadata = {
  title: 'Video Production & Creative Services',
  description: 'Brand videos, restaurant and café promos, product and food content, social reels, property walkthroughs and recurring content packages — brief to final delivery.',
  alternates: { canonical: '/services/video-production' },
}

export const dynamic = 'force-dynamic'

export default async function VideoProductionPage() {
  const catalog = await loadPricingCatalog(false)
  const category = catalog.categories.find(c => c.slug === 'video-production')
  return <DivisionDetail division={site.divisions[1]} pricingCategory={category} pricingDisclaimer={catalog.disclaimer} />
}
