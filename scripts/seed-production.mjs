import { PrismaClient } from '@prisma/client'
import { randomBytes, scryptSync } from 'crypto'

const db = new PrismaClient()

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

const LIVE_PORTFOLIO_ITEMS = [
  {
    title: 'Papilio Cafe',
    category: 'WEBSITE',
    division: 'WEB',
    summary: 'Coffee, shakes, mojitos and a full kitchen in Hanamkonda, Warangal — browse the menu and plan a visit.',
    thumbnailUrl: '/uploads/portfolio/papiliocafe.jpg',
    mediaUrl: null,
    projectUrl: 'https://papiliocafe.space-z.ai/',
    embeddable: true,
    featured: true,
    published: true,
    isDemo: false,
    sortOrder: 1,
  },
  {
    title: 'OVIANTO Cafe — Specialty Coffee & Console Gaming',
    category: 'WEBSITE',
    division: 'WEB',
    summary: 'A cosy specialty coffee house and console gaming lounge in Warangal / Hanamkonda, Telangana.',
    thumbnailUrl: '/uploads/portfolio/ovianto.jpg',
    mediaUrl: null,
    projectUrl: 'https://ovianto.space-z.ai/',
    embeddable: false,
    featured: false,
    published: true,
    isDemo: false,
    sortOrder: 3,
  },
  {
    title: 'The Café Downtown',
    category: 'WEBSITE',
    division: 'WEB',
    summary: 'Discover The Café Downtown in Hanamkonda — a neighbourhood café. Explore the café, discover the menu and plan your next visit.',
    thumbnailUrl: '/uploads/portfolio/cafedowntown.jpg',
    mediaUrl: null,
    projectUrl: 'https://cafedowntown.space-z.ai/',
    embeddable: true,
    featured: false,
    published: true,
    isDemo: false,
    sortOrder: 4,
  },
  {
    title: 'DSP Lounge — Premium Bar & Lounge',
    category: 'WEBSITE',
    division: 'WEB',
    summary: 'Exceptional drinks, great company and unforgettable evenings in the heart of Hounslow, West London.',
    thumbnailUrl: '/uploads/portfolio/dsplounge.jpg',
    mediaUrl: null,
    projectUrl: 'https://dsplounge.space-z.ai/',
    embeddable: true,
    featured: false,
    published: true,
    isDemo: false,
    sortOrder: 5,
  },
  {
    title: 'MAKIN THAI — takeaway promo reel',
    category: 'RESTAURANT_VIDEO',
    division: 'VIDEO',
    summary: 'A 17-second vertical promo for MAKIN THAI: the takeaway bag tossed mid-air in sharp focus, cut fast for social.',
    thumbnailUrl: null,
    mediaUrl: '/uploads/portfolio/a6238964-51bd-419d-ae88-2cf2b142f633.mp4',
    projectUrl: null,
    embeddable: false,
    featured: false,
    published: true,
    isDemo: false,
    sortOrder: 10,
  },
  {
    title: 'Ooveva — The In-House Café & Kitchen',
    category: 'WEBSITE',
    division: 'WEB',
    summary: 'Ooveva, the in-house café and kitchen in Hanamkonda — wood-fired-style pizzas, fresh pasta, burgers, coffee, shakes and desserts. Open daily 11 AM to 11 PM.',
    thumbnailUrl: '/uploads/portfolio/oovevacafe.jpg',
    mediaUrl: null,
    projectUrl: 'https://oovevacafe.space-z.ai/',
    embeddable: true,
    featured: false,
    published: true,
    isDemo: false,
    sortOrder: 10,
  },
]

async function main() {
  // 1. Seed the 6 initial portfolio items ONCE on a brand-new database only.
  //    Using `initialSeedCompleted` ensures that if the Founder later deletes
  //    all portfolio items on a persistent DB, restarting never brings them back.
  const seedMarker = await db.appSetting.findUnique({ where: { key: 'initialSeedCompleted' } })
  const existingPortfolio = await db.portfolioItem.count()
  if (!seedMarker && existingPortfolio === 0) {
    await db.portfolioItem.createMany({ data: LIVE_PORTFOLIO_ITEMS })
    console.log(`[seed-production] Seeded ${LIVE_PORTFOLIO_ITEMS.length} live portfolio items.`)
  } else {
    console.log(`[seed-production] Initial seed already applied (${existingPortfolio} portfolio items) — skipped.`)
  }
  if (!seedMarker) {
    await db.appSetting.upsert({
      where: { key: 'initialSeedCompleted' },
      create: { key: 'initialSeedCompleted', value: 'true' },
      update: { value: 'true' },
    })
  }

  // 2. Create ONLY the single real Founder account when env vars are supplied and no OWNER exists
  const ownerCount = await db.employee.count({ where: { role: 'OWNER' } })
  const founderEmail = process.env.FOUNDER_EMAIL?.trim().toLowerCase()
  const founderPassword = process.env.FOUNDER_PASSWORD
  const founderName = process.env.FOUNDER_NAME?.trim() || 'Founder'

  if (ownerCount === 0 && founderEmail && founderPassword) {
    await db.employee.create({
      data: {
        name: founderName,
        email: founderEmail,
        role: 'OWNER',
        department: 'Leadership & Administration',
        passwordHash: hashPassword(founderPassword),
        mustChangePassword: false,
        isActive: true,
      },
    })
    console.log(`[seed-production] Created single real Founder account (${founderEmail}). Zero fake accounts created.`)
  } else if (ownerCount === 0) {
    console.log('[seed-production] No OWNER account found. Set FOUNDER_EMAIL and FOUNDER_PASSWORD env vars to create your Founder login.')
  } else {
    console.log(`[seed-production] OWNER already exists (${ownerCount}) — skipped.`)
  }
}

main()
  .catch(err => {
    console.error('[seed-production] Failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
