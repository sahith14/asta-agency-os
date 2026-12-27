import type { Metadata } from 'next'
import { db } from '@/lib/db'
import { publicFileExists } from '@/lib/site-media'
import { categoryLabel } from '@/lib/site-content'
import { loadPricingCatalog } from '@/lib/public-pricing-server'
import { toEmbed } from '@/lib/embeds'
import { UltraHero } from '@/components/site/ultra/hero'
import { UltraWork } from '@/components/site/ultra/work'
import { UltraServices } from '@/components/site/ultra/services'
import { UltraAbout } from '@/components/site/ultra/about'
import { UltraProcess } from '@/components/site/ultra/process'
import { UltraConfigurator } from '@/components/site/ultra/configurator-section'
import { UltraContact } from '@/components/site/ultra/contact'
import type { ShowroomItem } from '@/components/site/ultra/work'

export const metadata: Metadata = {
  title: 'ASTA AGENCY — Design. Build. Grow.',
  description:
    'A creative and technology agency that helps brands build a powerful presence, create meaningful experiences, and grow with clarity and purpose. Websites, digital platforms and video production, delivered by one studio.',
  openGraph: {
    title: 'ASTA AGENCY — Design. Build. Grow.',
    description:
      'A creative and technology agency for websites, digital experiences and video production — one accountable studio from first brief to long-term growth.',
    type: 'website',
    url: 'https://astaportal.online',
    siteName: 'ASTA AGENCY',
  },
  alternates: { canonical: '/' },
}

export const dynamic = 'force-dynamic'

/**
 * HOME — "ULTRA" editorial monochrome brutalism (task ULTRA-1).
 * Strictly black & white. The wrapper carries `.site-mono` (neutral
 * near-black/white tokens) plus a film-grain overlay across the page.
 * ORDER IS FIXED:
 *   1. Cinematic hero (staircase display type; the white services ticker is
 *      the hero's closing edge — part of the hero, not a section)
 *   2. Selected Work  ← immediately after the hero, DB-backed
 *   3. Services & Capabilities (white plate, hover-invert division rows)
 *   4. About ASTA (black)
 *   5. Our Approach (white plate, seven steps)
 *   6. Project Configurator (opens the real configurator drawer)
 *   7. Contact / Enquiry (the real enquiry form)
 *   8. Footer (MonoFooter via the site layout)
 * Nothing may be inserted between the hero and the work section.
 * Data flow, ids (#work #services #packages #about #process #configurator
 * #contact) and honesty rules preserved; other public pages keep the mono
 * system via their own page-level wrappers.
 */
export default async function HomePage() {
  const [works, pricingCatalog] = await Promise.all([
    db.portfolioItem.findMany({
      where: { published: true },
      orderBy: [{ featured: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
      take: 12,
    }),
    loadPricingCatalog(false),
  ])

  const showroomItems: ShowroomItem[] = works.map(w => {
    // social platform links (YouTube / Instagram / Vimeo) play via their
    // official embed player — stored as embed URLs on save, detected here
    const isVideo = !!w.mediaUrl && (/\.(mp4|webm|mov)(\?|$)/i.test(w.mediaUrl) || !!toEmbed(w.mediaUrl))
    return {
      id: w.id,
      title: w.title,
      category: w.category,
      categoryLabel: categoryLabel(w.category),
      summary: w.summary,
      description: w.description,
      thumbnailUrl: w.thumbnailUrl,
      thumbOk: publicFileExists(w.thumbnailUrl),
      mediaUrl: w.mediaUrl,
      isVideo,
      projectUrl: w.projectUrl,
      embeddable: w.embeddable,
      division: w.division,
      year: w.createdAt ? new Date(w.createdAt).getFullYear() : null,
    }
  })

  return (
    /* ULTRA scope — .site-mono flips tokens to neutral black & white and
       scopes the ultra-* utilities in globals.css. Grain overlays all. */
    <div className="site-mono relative bg-black text-white">
      {/* film grain — viewport-fixed so scrolling never re-tiles a 6000px SVG filter */}
      <div
        aria-hidden="true"
        className="ultra-grain pointer-events-none fixed inset-0 z-20 will-change-transform [transform:translateZ(0)]"
      />

      {/* 1 — Cinematic hero (staircase type; white ticker closes it) */}
      <UltraHero />

      {/* 2 — Selected work: DB-backed, IMMEDIATELY after the hero */}
      <UltraWork items={showroomItems} />

      {/* 3 — Services & capabilities (white plate + #packages deep-link) */}
      <UltraServices catalog={pricingCatalog} />

      {/* 4 — About ASTA (real story, mission, why-us) */}
      <UltraAbout />

      {/* 5 — Our approach (the real seven steps, deep-linked as /#process) */}
      <UltraProcess />

      {/* 6 — Project configurator (opens the real configurator drawer) */}
      <UltraConfigurator />

      {/* 7 — Contact / enquiry (the real form + honest details) */}
      <UltraContact />
    </div>
  )
}
