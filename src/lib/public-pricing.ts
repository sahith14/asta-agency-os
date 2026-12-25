import { z } from 'zod'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ASTA AGENCY — PUBLIC "STARTING FROM" PRICING CATALOGUE
 * ─────────────────────────────────────────────────────────────────────────────
 * Single source of truth for regional public pricing (India INR / UK GBP).
 * Persisted in AppSetting (key: "publicPricingCatalog") so authorised admins
 * can manage names, descriptions, independent INR/GBP amounts, units,
 * availability and visibility from /app/pricing without touching code or
 * running destructive schema migrations.
 *
 * RULE: INR and GBP values are ALWAYS configured independently. Never convert
 * one currency to the other by an exchange rate.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const PRICING_SETTING_KEY = 'publicPricingCatalog'

export const PRICING_UNITS = ['project', 'month', 'video', 'session', 'image', 'design'] as const
export type PricingUnit = (typeof PRICING_UNITS)[number]

export const MARKET_CODES = ['IN', 'GB'] as const
export type MarketCode = (typeof MARKET_CODES)[number]

export const pricingItemSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400),
  priceInr: z.number().min(0).max(50_000_000),
  priceGbp: z.number().min(0).max(5_000_000),
  unit: z.enum(PRICING_UNITS),
  recurring: z.boolean().default(false),
  available: z.boolean().default(true),
  published: z.boolean().default(true),
  featured: z.boolean().default(false),
  enquiryService: z.string().trim().max(120),
  sortOrder: z.number().int().min(0).max(9999).default(0),
})

export const pricingCategorySchema = z.object({
  id: z.string().min(1).max(80),
  slug: z.string().min(1).max(80),
  name: z.string().trim().min(2).max(120),
  shortName: z.string().trim().min(2).max(60),
  tagline: z.string().trim().max(240),
  description: z.string().trim().max(600),
  href: z.string().trim().max(120),
  published: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  items: z.array(pricingItemSchema),
})

export const pricingCatalogSchema = z.object({
  disclaimer: z.string().trim().min(10).max(1000),
  categories: z.array(pricingCategorySchema).min(1),
})

export type PricingItem = z.infer<typeof pricingItemSchema>
export type PricingCategory = z.infer<typeof pricingCategorySchema>
export type PricingCatalog = z.infer<typeof pricingCatalogSchema>

export const PRICING_DISCLAIMER =
  'All prices are starting estimates. Final quotations depend on project scope, deliverables, production requirements and timelines. Additional expenses such as travel, location hire, talent, premium assets, domain registration and third-party services may be quoted separately. Applicable taxes are extra.'

export const DEFAULT_PRICING_CATALOG: PricingCatalog = {
  disclaimer: PRICING_DISCLAIMER,
  categories: [
    {
      id: 'video-production',
      slug: 'video-production',
      name: 'Video Production',
      shortName: 'Video Production',
      tagline: 'Short-form reels, long-form films and brand storytelling.',
      description:
        'Planned creative direction, on-location filming, editing, colour and sound — delivered ready for the platforms your audience actually uses.',
      href: '/services/video-production',
      published: true,
      sortOrder: 1,
      items: [
        {
          id: 'vid-single-reel',
          name: 'Single short-form reel',
          description: 'One vertical, platform-ready reel with creative direction, filming, edit, colour grade and licensed audio.',
          priceInr: 7500,
          priceGbp: 150,
          unit: 'video',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Video — social reels package',
          sortOrder: 1,
        },
        {
          id: 'vid-6-monthly',
          name: '6 videos per month',
          description: 'Recurring monthly reel production with planned shoot coverage, editing, colour, sound and revision rounds.',
          priceInr: 35000,
          priceGbp: 720,
          unit: 'month',
          recurring: true,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Video — social reels package',
          sortOrder: 2,
        },
        {
          id: 'vid-8-monthly',
          name: '8 videos per month',
          description: 'Expanded monthly content retainer built for brands publishing consistently across short-form channels.',
          priceInr: 45000,
          priceGbp: 900,
          unit: 'month',
          recurring: true,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Video — social reels package',
          sortOrder: 3,
        },
        {
          id: 'vid-12-monthly',
          name: '12 videos per month',
          description: 'High-cadence monthly video production covering product, venue, story and promotional formats.',
          priceInr: 65000,
          priceGbp: 1200,
          unit: 'month',
          recurring: true,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Video — social reels package',
          sortOrder: 4,
        },
        {
          id: 'vid-15-monthly',
          name: '15 videos per month',
          description: 'Full-scale monthly creative production package for high-output brands and hospitality groups.',
          priceInr: 100000,
          priceGbp: 1500,
          unit: 'month',
          recurring: true,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Video — social reels package',
          sortOrder: 5,
        },
        {
          id: 'vid-youtube-long',
          name: 'YouTube / long-form video',
          description: 'Structured horizontal production for YouTube features, interviews, founder stories and in-depth brand content.',
          priceInr: 15000,
          priceGbp: 300,
          unit: 'video',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Video — brand film',
          sortOrder: 6,
        },
        {
          id: 'vid-brand-film',
          name: 'Brand film / promotional film',
          description: 'Flagship promotional film designed to anchor your website, launch campaign or sales presentations.',
          priceInr: 25000,
          priceGbp: 500,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Video — brand film',
          sortOrder: 7,
        },
      ],
    },
    {
      id: 'photography',
      slug: 'photography',
      name: 'Photography',
      shortName: 'Photography',
      tagline: 'Product, food, brand, portrait and interior photography.',
      description:
        'Clean, commercial photography styled and retouched for websites, menus, e-commerce stores and brand libraries.',
      href: '/services/photography',
      published: true,
      sortOrder: 2,
      items: [
        {
          id: 'photo-product',
          name: 'Product photography session',
          description: 'Studio or on-site product photography crafted for e-commerce listings, lookbooks and print collateral.',
          priceInr: 7500,
          priceGbp: 180,
          unit: 'session',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Photography — product session',
          sortOrder: 1,
        },
        {
          id: 'photo-food',
          name: 'Food photography session',
          description: 'Menu and signature-dish photography for restaurants, cafés and food brands, shot with natural styling.',
          priceInr: 8500,
          priceGbp: 200,
          unit: 'session',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Photography — food session',
          sortOrder: 2,
        },
        {
          id: 'photo-corporate',
          name: 'Corporate / brand photography',
          description: 'Editorial brand library covering your team, workspace, process and customer-facing environment.',
          priceInr: 15000,
          priceGbp: 350,
          unit: 'session',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Photography — corporate / brand',
          sortOrder: 3,
        },
        {
          id: 'photo-headshots',
          name: 'Professional headshots',
          description: 'Consistent, natural portraits for founders, leadership teams and staff profiles.',
          priceInr: 5000,
          priceGbp: 120,
          unit: 'session',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Photography — professional headshots',
          sortOrder: 4,
        },
        {
          id: 'photo-interior',
          name: 'Interior / property photography',
          description: 'Architectural and hospitality photography capturing light, layout and atmosphere clearly.',
          priceInr: 8000,
          priceGbp: 200,
          unit: 'session',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Photography — interior / property',
          sortOrder: 5,
        },
        {
          id: 'photo-retouching',
          name: 'Image retouching',
          description: 'Professional colour correction, blemish cleanup, background refinement and export prep per image.',
          priceInr: 500,
          priceGbp: 10,
          unit: 'image',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Photography — image retouching',
          sortOrder: 6,
        },
      ],
    },
    {
      id: 'web-development',
      slug: 'web-development',
      name: 'Website Development',
      shortName: 'Web Development',
      tagline: 'Fast, responsive websites, online stores and custom web applications.',
      description:
        'Built around your business, content and functionality requirements — with clearly separated one-time build and optional monthly care/hosting plans.',
      href: '/services/web-development',
      published: true,
      sortOrder: 3,
      items: [
        {
          id: 'web-landing',
          name: 'Landing page',
          description: 'Focused single-page website built to present an offer clearly and capture enquiries.',
          priceInr: 25000,
          priceGbp: 299,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Website design & development',
          sortOrder: 1,
        },
        {
          id: 'web-starter',
          name: 'Starter business website',
          description: 'Clean, mobile-first multi-section website ideal for new and local businesses getting online properly.',
          priceInr: 45000,
          priceGbp: 499,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Website design & development',
          sortOrder: 2,
        },
        {
          id: 'web-professional',
          name: 'Professional multi-page website',
          description: 'Designed around your business, content and functionality requirements with full responsive build and enquiry flows.',
          priceInr: 75000,
          priceGbp: 899,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Website design & development',
          sortOrder: 3,
        },
        {
          id: 'web-ecommerce',
          name: 'E-commerce website',
          description: 'Online store with product catalogue, cart, checkout and payment setup tailored to your fulfilment flow.',
          priceInr: 125000,
          priceGbp: 1499,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'E-commerce website',
          sortOrder: 4,
        },
        {
          id: 'web-custom-app',
          name: 'Custom web application',
          description: 'Bespoke portals, booking platforms, dashboards and operational tools engineered around your workflow.',
          priceInr: 150000,
          priceGbp: 2500,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Custom web app / portal',
          sortOrder: 5,
        },
        {
          id: 'web-maintenance',
          name: 'Website maintenance',
          description: 'Recurring care plan covering updates, security patches, uptime checks, backups and minor content updates.',
          priceInr: 2500,
          priceGbp: 49,
          unit: 'month',
          recurring: true,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Hosting & maintenance',
          sortOrder: 6,
        },
        {
          id: 'web-hosting',
          name: 'Website hosting',
          description: 'Managed recurring hosting with SSL, daily backups and monitoring. Domain registration is quoted separately.',
          priceInr: 1500,
          priceGbp: 29,
          unit: 'month',
          recurring: true,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Hosting & maintenance',
          sortOrder: 7,
        },
      ],
    },
    {
      id: 'graphic-design-branding',
      slug: 'graphic-design-branding',
      name: 'Graphic Design & Branding',
      shortName: 'Design & Branding',
      tagline: 'Distinctive visual identities, print collateral and social design.',
      description:
        'Restrained, purposeful brand systems and publication-ready artwork built for digital and print consistency.',
      href: '/services/graphic-design-branding',
      published: true,
      sortOrder: 4,
      items: [
        {
          id: 'gfx-logo',
          name: 'Logo design',
          description: 'Primary logo mark with wordmark lockups, monochrome variants and production-ready vector exports.',
          priceInr: 8000,
          priceGbp: 150,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Graphic design & branding',
          sortOrder: 1,
        },
        {
          id: 'gfx-mini-identity',
          name: 'Mini brand identity',
          description: 'Logo suite, colour palette, typography pairing and a concise brand usage sheet for fast launch.',
          priceInr: 20000,
          priceGbp: 350,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Graphic design & branding',
          sortOrder: 2,
        },
        {
          id: 'gfx-complete-identity',
          name: 'Complete brand identity',
          description: 'Comprehensive visual system with logo suite, guidelines book, templates and brand stationery direction.',
          priceInr: 35000,
          priceGbp: 650,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Graphic design & branding',
          sortOrder: 3,
        },
        {
          id: 'gfx-social-single',
          name: 'Social media design',
          description: 'Single custom-designed post, carousel cover or promotional graphic matched to your brand system.',
          priceInr: 1500,
          priceGbp: 25,
          unit: 'design',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Graphic design & branding',
          sortOrder: 4,
        },
        {
          id: 'gfx-social-pack-10',
          name: '10-design social media pack',
          description: 'Ten cohesive social graphics delivered ready to publish across Instagram, LinkedIn or print-digital promos.',
          priceInr: 12000,
          priceGbp: 180,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Graphic design & branding',
          sortOrder: 5,
        },
        {
          id: 'gfx-brochure',
          name: 'Brochure / flyer design',
          description: 'Print-ready and digital brochures, leaflets or promotional flyers with clear hierarchy and typography.',
          priceInr: 3000,
          priceGbp: 75,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Graphic design & branding',
          sortOrder: 6,
        },
        {
          id: 'gfx-menu',
          name: 'Restaurant menu design',
          description: 'Tailored dine-in, takeaway and digital QR menus crafted around your venue aesthetic and readability.',
          priceInr: 5000,
          priceGbp: 99,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Graphic design & branding',
          sortOrder: 7,
        },
        {
          id: 'gfx-deck',
          name: 'Presentation / pitch deck',
          description: 'Structured, cleanly designed slide decks for client proposals, investor pitches and brand overviews.',
          priceInr: 7500,
          priceGbp: 150,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Graphic design & branding',
          sortOrder: 8,
        },
      ],
    },
    {
      id: 'content-strategy',
      slug: 'content-strategy',
      name: 'Content Strategy & Creative Planning',
      shortName: 'Content Strategy',
      tagline: 'Clear creative direction, content calendars and messaging.',
      description:
        'Focused creative planning so every shoot, design and website page works together with intent — without generic digital marketing retainers.',
      href: '/services/content-strategy',
      published: true,
      sortOrder: 5,
      items: [
        {
          id: 'strat-consultation',
          name: 'Creative strategy consultation',
          description: 'Focused working session covering brand positioning, visual opportunities and a practical creative roadmap.',
          priceInr: 5000,
          priceGbp: 100,
          unit: 'session',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Content strategy & creative planning',
          sortOrder: 1,
        },
        {
          id: 'strat-30-day',
          name: '30-day content strategy',
          description: 'Structured monthly plan defining content pillars, creative formats, hooks and production priorities.',
          priceInr: 10000,
          priceGbp: 199,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: true,
          enquiryService: 'Content strategy & creative planning',
          sortOrder: 2,
        },
        {
          id: 'strat-calendar',
          name: 'Monthly content calendar',
          description: 'Organised month-by-month production and publishing schedule mapped to your upcoming shoots and launches.',
          priceInr: 7500,
          priceGbp: 149,
          unit: 'month',
          recurring: true,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Content strategy & creative planning',
          sortOrder: 3,
        },
        {
          id: 'strat-messaging',
          name: 'Brand messaging and creative direction',
          description: 'Tone-of-voice framework, key brand narratives and visual direction briefs to align web, photo and video.',
          priceInr: 15000,
          priceGbp: 299,
          unit: 'project',
          recurring: false,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Content strategy & creative planning',
          sortOrder: 4,
        },
        {
          id: 'strat-monthly',
          name: 'Monthly creative strategy',
          description: 'Ongoing monthly creative direction, concept development, shoot planning and post-production review.',
          priceInr: 18000,
          priceGbp: 350,
          unit: 'month',
          recurring: true,
          available: true,
          published: true,
          featured: false,
          enquiryService: 'Content strategy & creative planning',
          sortOrder: 5,
        },
      ],
    },
  ],
}

export function unitSuffix(unit: PricingUnit): string {
  switch (unit) {
    case 'month':
      return '/month'
    case 'image':
      return '/image'
    case 'design':
      return '/design'
    case 'video':
      return '/video'
    case 'session':
      return '/session'
    default:
      return ''
  }
}

export function formatRegionalAmount(amount: number, market: MarketCode): string {
  if (market === 'IN') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount)
  }
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatStartingPrice(
  item: Pick<PricingItem, 'priceInr' | 'priceGbp' | 'unit'>,
  market: MarketCode,
): string {
  const amount = market === 'IN' ? item.priceInr : item.priceGbp
  return `Starting from ${formatRegionalAmount(amount, market)}${unitSuffix(item.unit)}`
}

export function categoryLowestPrice(
  category: Pick<PricingCategory, 'items'>,
  market: MarketCode,
): { amount: number; unit: PricingUnit; formatted: string } | null {
  const active = category.items.filter(i => i.published && i.available)
  if (active.length === 0) return null
  const sorted = [...active].sort((a, b) => {
    const pa = market === 'IN' ? a.priceInr : a.priceGbp
    const pb = market === 'IN' ? b.priceInr : b.priceGbp
    return pa - pb
  })
  const min = sorted[0]
  const amount = market === 'IN' ? min.priceInr : min.priceGbp
  return {
    amount,
    unit: min.unit,
    formatted: `${formatRegionalAmount(amount, market)}${unitSuffix(min.unit)}`,
  }
}

export function filterPublishedCatalog(catalog: PricingCatalog): PricingCatalog {
  return {
    disclaimer: catalog.disclaimer,
    categories: [...catalog.categories]
      .filter(c => c.published)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(c => ({
        ...c,
        items: [...c.items]
          .filter(i => i.published)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      })),
  }
}

/** Match an enquiry/configurator service label to the best starting-from reference item. */
export function findReferenceItemForEnquiryService(
  catalog: PricingCatalog,
  serviceLabel: string,
): PricingItem | null {
  const items = catalog.categories.flatMap(c => c.items).filter(i => i.published && i.available)
  const exactName = items.find(i => i.name.toLowerCase() === serviceLabel.toLowerCase())
  if (exactName) return exactName
  const matches = items.filter(i => i.enquiryService.toLowerCase() === serviceLabel.toLowerCase())
  if (matches.length === 0) return null
  return [...matches].sort((a, b) => a.priceGbp - b.priceGbp)[0]
}
