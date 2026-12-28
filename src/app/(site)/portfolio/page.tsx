import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ImageIcon } from 'lucide-react'
import { db } from '@/lib/db'
import { resolvePublicPortfolioMedia } from '@/lib/site-media'
import { categoryLabel, PORTFOLIO_CATEGORIES } from '@/lib/site-content'
import { toEmbed } from '@/lib/embeds'
import { PortfolioCard, type PortfolioCardItem } from '@/components/site/portfolio/portfolio-card'
import { SitePreviewModal } from '@/components/site/preview/site-preview-modal'
import { cn } from '@/lib/utils'

export const metadata: Metadata = {
  title: 'Our Work',
  description: 'A selection of website projects and video production work — including clearly labelled sample projects that show our style and scope.',
  alternates: { canonical: '/portfolio' },
}

export const dynamic = 'force-dynamic'

/**
 * PORTFOLIO — monochrome browsing experience (task MONO-2). Database-backed
 * (published entries only), server-side category filters via ?category=,
 * featured/sortOrder ordering, honest empty state per category, Sample
 * labelling for demo pieces, real external links only. Query failures render
 * an explicit error state — never fabricated content.
 */
export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>
}) {
  const { category } = await searchParams
  const active = PORTFOLIO_CATEGORIES.some(c => c.value === category) ? category : null

  const raw = await db.portfolioItem.findMany({
    where: { published: true, ...(active ? { category: active } : {}) },
    orderBy: [{ featured: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
  }).catch(() => null)
  const queryFailed = raw === null
  const items = raw ?? []
  const cards: PortfolioCardItem[] = items.map(w => {
    const resolvedThumb = resolvePublicPortfolioMedia(w.thumbnailUrl, 'image')
    const resolvedMedia = resolvePublicPortfolioMedia(w.mediaUrl, 'media')
    return {
      id: w.id,
      title: w.title,
      categoryLabel: categoryLabel(w.category),
      summary: w.summary,
      division: w.division,
      featured: w.featured,
      // social platform links (YouTube / Instagram / Vimeo) play via their
      // official embed player — stored as embed URLs on save, detected here
      isVideo: !!resolvedMedia && (/\.(mp4|webm|mov)(\?|$)/i.test(resolvedMedia) || !!toEmbed(resolvedMedia)),
      mediaUrl: resolvedMedia,
      thumbOk: resolvedThumb !== null,
      thumbnailUrl: resolvedThumb,
      projectUrl: w.projectUrl,
      embeddable: w.embeddable,
    }
  })

  return (
    <div className="site-mono relative bg-black text-white">
      {/* masthead */}
      <section className="relative overflow-hidden border-b border-white/10 pt-28" aria-labelledby="portfolio-heading">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 top-0 h-72 w-72 rounded-full bg-white/[0.05] blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Portfolio
          </p>
          <h1 id="portfolio-heading" className="mt-6 max-w-3xl text-balance text-[clamp(2.4rem,5.5vw,4.5rem)] font-light leading-[1.06] tracking-[-0.03em]">
            Our{' '}
            <span className="font-serif-display font-normal italic">work.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-pretty text-base leading-relaxed text-white/60 sm:text-lg">
            Websites we have built and videos we have produced — real client
            outcomes, chosen to show style and scope.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-20" aria-label="Portfolio items">
        {/* category filter — server-side via query param */}
        <nav aria-label="Filter by category" className="flex flex-wrap gap-2.5">
          <Link
            href="/portfolio"
            aria-current={active === null ? 'true' : undefined}
            className={cn(
              'mono-label inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-[0.58rem] transition-all duration-300',
              active === null
                ? 'border-white bg-white text-black'
                : 'border-white/20 text-white/60 hover:border-white/50 hover:text-white'
            )}
          >
            All work
          </Link>
          {PORTFOLIO_CATEGORIES.map(c => (
            <Link
              key={c.value}
              href={`/portfolio?category=${c.value}`}
              aria-current={active === c.value ? 'true' : undefined}
              className={cn(
                'mono-label inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-[0.58rem] transition-all duration-300',
                active === c.value
                  ? 'border-white bg-white text-black'
                  : 'border-white/20 text-white/60 hover:border-white/50 hover:text-white'
              )}
            >
              {c.label}
            </Link>
          ))}
        </nav>

        {queryFailed ? (
          /* explicit error state — honest, no fabricated content */
          <div className="mt-12 border border-white/10 p-12 text-center sm:p-16">
            <p className="mono-label text-white/40">[ Archive unavailable ]</p>
            <p className="mx-auto mt-5 max-w-md text-xl font-light leading-snug">
              The portfolio could not be loaded right now.
            </p>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/50">
              Please try again shortly — or ask us directly for recent examples.
            </p>
            <Link
              href="/contact"
              className="mt-8 inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[0.78rem] font-semibold uppercase tracking-[0.16em] text-black transition-colors duration-300 hover:bg-white/85"
            >
              Request examples
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : items.length === 0 ? (
          <div className="mt-12 border border-white/10 p-12 text-center sm:p-16">
            <p className="mono-label text-white/40">[ Archive / Empty ]</p>
            <span className="mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/[0.04]">
              <ImageIcon className="h-5 w-5 text-white/70" strokeWidth={1.4} aria-hidden="true" />
            </span>
            <p className="mx-auto mt-6 max-w-md text-xl font-light leading-snug sm:text-2xl">
              No published work in this category yet
            </p>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/50">
              We add portfolio pieces regularly. Ask us for relevant examples and
              we&apos;ll share them directly.
            </p>
            <Link
              href="/contact"
              className="mt-8 inline-flex min-h-12 items-center gap-2.5 rounded-full border border-white/25 px-7 text-[0.78rem] font-medium uppercase tracking-[0.16em] text-white/85 transition-colors duration-300 hover:border-white/60 hover:text-white"
            >
              Request examples
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-12 grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-8 lg:gap-y-12" data-testid="portfolio-grid">
            {cards.map((item, i) => (
              <PortfolioCard key={item.id} item={item} index={i} />
            ))}
          </div>
        )}
      </section>

      {/* closing CTA */}
      <section className="border-t border-white/10 bg-white/[0.015]" aria-label="Call to action">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-5 py-14 text-center sm:px-8 sm:text-left lg:flex-row lg:px-12">
          <p className="max-w-xl text-lg font-light text-white/85 sm:text-xl">
            Want work like this for your business?
          </p>
          <Link
            href="/contact"
            className="group inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[0.78rem] font-semibold uppercase tracking-[0.16em] text-black transition-colors duration-300 hover:bg-white/85"
          >
            Discuss your project
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* live in-site preview of delivered websites (opened by cards) */}
      <SitePreviewModal />
    </div>
  )
}
