/**
 * Seed the five real showcase websites as published PortfolioItems.
 * Thumbnails are actual desktop screenshots (captured 2026-12-19) served from
 * /uploads/portfolio/. embeddable reflects each site's real iframe policy
 * (ovianto.space-z.ai sends X-Frame-Options: DENY → false).
 * Run once: bun scripts/seed-showcase.ts
 */
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

const SITES = [
  {
    title: 'Ooveva — The In-House Café & Kitchen',
    summary:
      'Ooveva, the in-house café and kitchen in Nakkala Gutta, Hanamkonda — wood-fired-style pizzas, fresh pasta, burgers, sandwiches, classic and iced coffee, thick milkshakes and desserts. Open daily 11 AM – 11 PM.',
    projectUrl: 'https://oovevacafe.space-z.ai/',
    thumbnailUrl: '/uploads/portfolio/oovevacafe.jpg',
    embeddable: true,
    sortOrder: 1,
  },
  {
    title: 'Papilio Cafe',
    summary: 'Coffee, shakes, mojitos and a full kitchen in Hanamkonda, Warangal — browse the menu and plan a visit.',
    projectUrl: 'https://papiliocafe.space-z.ai/',
    thumbnailUrl: '/uploads/portfolio/papiliocafe.jpg',
    embeddable: true,
    sortOrder: 2,
  },
  {
    title: 'OVIANTO Cafe — Specialty Coffee & Console Gaming',
    summary: 'A cosy specialty coffee house and console gaming lounge in Warangal / Hanamkonda, Telangana.',
    projectUrl: 'https://ovianto.space-z.ai/',
    thumbnailUrl: '/uploads/portfolio/ovianto.jpg',
    embeddable: false, // x-frame-options: DENY
    sortOrder: 3,
  },
  {
    title: 'The Café Downtown',
    summary: 'Discover The Café Downtown in Hanamkonda — a neighbourhood café. Explore the café, discover the menu and plan your next visit.',
    projectUrl: 'https://cafedowntown.space-z.ai/',
    thumbnailUrl: '/uploads/portfolio/cafedowntown.jpg',
    embeddable: true,
    sortOrder: 4,
  },
  {
    title: 'DSP Lounge — Premium Bar & Lounge',
    summary: 'Exceptional drinks, great company and unforgettable evenings in the heart of Hounslow, West London.',
    projectUrl: 'https://dsplounge.space-z.ai/',
    thumbnailUrl: '/uploads/portfolio/dsplounge.jpg',
    embeddable: true,
    sortOrder: 5,
  },
]

async function main() {
  // Founder is looked up live — the DB was re-bootstrapped once (new cuids),
  // so a hardcoded id would break the foreign key.
  const founder = await db.employee.findUnique({ where: { email: 'founder@astas.local' } })
  if (!founder) throw new Error('founder@astas.local not found — run bootstrap first')
  const FOUNDER_ID = founder.id
  for (const s of SITES) {
    const existing = await db.portfolioItem.findFirst({ where: { projectUrl: s.projectUrl } })
    if (existing) {
      console.log(`skip (exists): ${s.title}`)
      continue
    }
    const item = await db.portfolioItem.create({
      data: {
        title: s.title,
        category: 'WEBSITE',
        division: 'WEB',
        summary: s.summary,
        projectUrl: s.projectUrl,
        thumbnailUrl: s.thumbnailUrl,
        embeddable: s.embeddable,
        published: true,
        isDemo: false,
        sortOrder: s.sortOrder,
        createdById: FOUNDER_ID,
      },
    })
    console.log(`created: ${item.title} → ${item.id}`)
  }
}

main()
  .catch(e => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
