'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ULTRA WORK — "Selected Work." (#work — section 02, task ULTRA-1)
 * ─────────────────────────────────────────────────────────────────────────────
 * DB-backed, immediately after the hero (the white ticker is the hero's
 * bottom edge, not a section in between — order rule preserved).
 *
 *  · Giant "THE WORK." header with a live piece count and a /portfolio link.
 *  · Category filter chips (ALL WORK + only categories present in the data)
 *    as hard square toggles — active chip is solid white on black.
 *  · Cards carry a giant OUTLINED numeral (01, 02, …) beside the title; every
 *    5th piece spans two columns as a wide feature. Website cards open a LIVE
 *    IN-SITE PREVIEW of the delivered site (SitePreviewModal); video cards play
 *    INLINE — Instagram-style autoplay muted loop with a sound toggle
 *    (LoopingVideo). Never a fake destination.
 *  · Honest empty state — when nothing is published the grid is replaced by a
 *    giant outlined "YOUR PROJECT HERE." + a configurator CTA. No fabricated
 *    portfolio pieces, ever.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, ArrowRight, Film, Globe } from 'lucide-react'
import { categoryLabel } from '@/lib/site-content'
import { useConfigurator } from '@/components/site/configurator/configurator-store'
import { useSitePreview } from '@/components/site/preview/site-preview-store'
import { SitePreviewModal } from '@/components/site/preview/site-preview-modal'
import { LoopingVideo } from '@/components/site/preview/looping-video'
import { cn } from '@/lib/utils'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

/** Portfolio card payload produced by the home page's Prisma query. */
export interface ShowroomItem {
  id: string
  title: string
  category: string
  categoryLabel: string
  summary: string
  description: string | null
  thumbnailUrl: string | null
  thumbOk: boolean
  mediaUrl: string | null
  isVideo: boolean
  projectUrl: string | null
  /** Can the projectUrl be live-previewed in an iframe on our site? */
  embeddable: boolean
  /** WEB | VIDEO — which real ASTA division produced the piece. */
  division?: string | null
  /** Year the piece was added to the portfolio (from createdAt). */
  year?: number | null
}

/** Category-appropriate local fallbacks; null → hairline plate with an icon. */
const FALLBACK_BY_CATEGORY: Record<string, string | null> = {
  WEBSITE: '/images/site/work-website.jpg',
  RESTAURANT_VIDEO: '/images/site/work-restaurant-reel.jpg',
  REAL_ESTATE_VIDEO: '/images/site/work-realestate.jpg',
  PRODUCT_PHOTO: '/images/site/work-product.jpg',
  BRAND_VIDEO: null,
}
const DEFAULT_FALLBACK = '/images/site/hero-studio.jpg'

function divisionLabel(division?: string | null): string {
  if (division === 'WEB') return 'Web & Digital'
  if (division === 'VIDEO') return 'Video & Creative'
  return 'Studio work'
}

/** Wide feature card every 5th item — alternating editorial proportions. */
function isFeatureSlot(idx: number): boolean {
  return idx % 5 === 0
}

function WorkCard({ item, idx }: { item: ShowroomItem; idx: number }) {
  const wide = isFeatureSlot(idx)
  const numeral = String(idx + 1).padStart(2, '0')
  const openPreview = useSitePreview(s => s.openPreview)

  const fallbackImage =
    item.thumbOk && item.thumbnailUrl ? null : (FALLBACK_BY_CATEGORY[item.category] ?? DEFAULT_FALLBACK)
  const src = item.thumbOk && item.thumbnailUrl ? item.thumbnailUrl : fallbackImage
  const sizes = wide
    ? '(max-width: 1024px) 100vw, 62vw'
    : '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 31vw'

  /** Video pieces play inline (muted loop + sound toggle); sites preview live. */
  const isVideoItem = item.isVideo && !!item.mediaUrl
  const isSiteItem = !isVideoItem && !!item.projectUrl

  const media = isVideoItem && item.mediaUrl ? (
    <div className="relative w-full overflow-hidden border-b border-white/15 bg-black">
      {/* No forced aspect here — LoopingVideo sizes its own box to the uploaded
          file's natural ratio (16:9/9:16/1:1/…), object-contain, zero crop. */}
      <LoopingVideo
        src={item.mediaUrl}
        title={item.title}
        poster={item.thumbOk && item.thumbnailUrl ? item.thumbnailUrl : null}
      />
      <span className="mono-label pointer-events-none absolute left-4 top-4 z-10 inline-flex items-center gap-2 border border-white/25 bg-black/60 px-3 py-1.5 text-[0.58rem] text-white/85">
        <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
        Looping video
      </span>
    </div>
  ) : (
    <div
      className={cn(
        'relative w-full overflow-hidden border-b border-white/15 bg-white/[0.02]',
        wide ? 'aspect-[16/9] lg:aspect-[21/10]' : 'aspect-[4/3]'
      )}
    >
      {src ? (
        <Image
          src={src}
          alt={`${item.title} — ${item.categoryLabel}`}
          fill
          sizes={sizes}
          className="work-media object-cover transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white/[0.06] via-transparent to-white/[0.03] text-white/35">
          {item.category === 'WEBSITE' ? (
            <Globe className="h-9 w-9" strokeWidth={1.2} aria-hidden="true" />
          ) : (
            <Film className="h-9 w-9" strokeWidth={1.2} aria-hidden="true" />
          )}
        </div>
      )}
    </div>
  )

  const body = (
    <div className="flex flex-1 gap-5 p-5 sm:gap-6 sm:p-6">
      <span
        aria-hidden="true"
        className="ultra-stroke-w shrink-0 pt-1 font-dharma text-[clamp(2.2rem,3.8vw,3.4rem)] leading-[0.85]"
      >
        {numeral}
      </span>
      <div className="min-w-0 flex-1">
        <div className="mono-label flex flex-wrap gap-x-4 gap-y-1 text-white/45">
          <span>TAG: {item.categoryLabel}</span>
          <span>TYPE: {divisionLabel(item.division)}</span>
          {item.year ? <span>YEAR: {item.year}</span> : null}
        </div>
        <h3 className={cn('mt-3 leading-[1.08]', wide ? 'text-2xl sm:text-[1.9rem]' : 'text-xl sm:text-2xl')}>
          {item.title}
        </h3>
        <p className="mt-2 line-clamp-2 text-[0.85rem] leading-relaxed text-white/50">{item.summary}</p>
        <p className="mono-label mt-5 flex items-center gap-2 text-white/70 transition-colors duration-300 group-hover:text-white">
          {isVideoItem
            ? 'AUTOPLAY · LOOP · TAP FOR SOUND'
            : isSiteItem
              ? 'LIVE PREVIEW'
              : 'STUDIO ARCHIVE'}
          <ArrowUpRight
            className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </p>
      </div>
    </div>
  )

  const className = cn(
    'group relative flex w-full flex-col border border-white/15 bg-black text-left transition-colors duration-500 hover:border-white/40'
  )

  /* Website card → the whole card opens the in-site live preview. */
  if (isSiteItem && item.projectUrl) {
    const projectUrl = item.projectUrl // narrowed once — closures can't re-narrow properties
    return (
      <button
        type="button"
        onClick={() =>
          openPreview({
            title: item.title,
            url: projectUrl,
            embeddable: item.embeddable,
            categoryLabel: item.categoryLabel,
            divisionLabel: divisionLabel(item.division),
            thumbUrl: src,
          })
        }
        data-testid="work-preview-card"
        aria-label={`${item.title} — preview the live site`}
        className={className}
      >
        {media}
        {body}
      </button>
    )
  }

  /* Video card → inline looping player (sound toggle inside). */
  return (
    <article className={className} data-testid="work-video-card">
      {media}
      {body}
    </article>
  )
}

export function UltraWork({ items }: { items: ShowroomItem[] }) {
  const reduced = useReducedMotion()
  const openConfigurator = useConfigurator(s => s.openConfigurator)
  const [filter, setFilter] = useState<string>('ALL')

  const cats = useMemo(
    () => Array.from(new Set(items.map(i => i.category))),
    [items]
  )
  const shown = filter === 'ALL' ? items : items.filter(i => i.category === filter)

  const enter = (idx: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 30 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, margin: '-60px' },
          transition: { duration: 0.8, ease: EASE, delay: (idx % 3) * 0.07 },
        }

  const reveal = (delay = 0) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 26 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, margin: '-80px' },
          transition: { duration: 0.85, delay, ease: EASE },
        }

  return (
    <section id="work" aria-label="Selected work" className="relative scroll-mt-24">
      <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        {/* ── header ─────────────────────────────────────────────────────── */}
        <motion.header {...reveal(0)} className="flex flex-wrap items-end justify-between gap-6 border-b border-white/15 pb-8">
          <div>
            <p className="mono-label flex items-center gap-3 text-white/50">
              <span aria-hidden="true" className="mono-hairline h-px w-12" />
              01 — Selected work
            </p>
            <h2 className="mt-5 text-[clamp(2.8rem,7vw,6.5rem)] leading-[0.95]">
              THE WORK<span className="text-white/40">.</span>
            </h2>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <p className="mono-label text-white/40">
              {items.length} {items.length === 1 ? 'PIECE' : 'PIECES'} — PUBLISHED
            </p>
            <Link
              href="/portfolio"
              className="mono-label inline-flex min-h-11 items-center gap-2 text-white/60 transition-colors duration-300 hover:text-white"
            >
              VIEW ALL PROJECTS
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </motion.header>

        {items.length === 0 ? (
          /* ── honest empty state — nothing fabricated ─────────────────── */
          <motion.div
            {...reveal(0.1)}
            className="mt-12 border border-dashed border-white/25 px-6 py-16 text-center sm:py-24"
          >
            <p
              aria-hidden="true"
              className="ultra-stroke-w font-dharma text-[clamp(2.6rem,9vw,8rem)] leading-[0.95]"
            >
              YOUR PROJECT
            </p>
            <p className="font-dharma text-[clamp(2.6rem,9vw,8rem)] leading-[0.95]">HERE.</p>
            <p className="mx-auto mt-8 max-w-md text-pretty text-sm leading-relaxed text-white/55 sm:text-base">
              The archive is empty right now — real client work only, nothing fabricated,
              ever. Yours can be the first piece on this wall.
            </p>
            <button
              type="button"
              onClick={() => openConfigurator()}
              data-testid="work-empty-cta"
              className="group mt-10 inline-flex min-h-12 items-center gap-3 border border-white bg-white px-8 text-[0.8rem] font-semibold uppercase tracking-[0.18em] text-black transition-colors duration-300 hover:bg-black hover:text-white"
            >
              Start a project
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>
          </motion.div>
        ) : (
          <>
            {/* ── category chips — only categories present in the data ───── */}
            <motion.div {...reveal(0.05)} className="mt-8 flex flex-wrap gap-2.5">
              {['ALL', ...cats].map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFilter(c)}
                  data-testid={`work-filter-${c}`}
                  aria-pressed={filter === c}
                  className={cn(
                    'mono-label min-h-10 border px-4 py-2.5 transition-colors duration-300',
                    filter === c
                      ? 'border-white bg-white text-black'
                      : 'border-white/25 text-white/60 hover:border-white/60 hover:text-white'
                  )}
                >
                  {c === 'ALL' ? 'ALL WORK' : categoryLabel(c).toUpperCase()}
                </button>
              ))}
            </motion.div>

            {shown.length === 0 ? (
              <p className="mt-16 text-sm text-white/45">
                Nothing published in this category yet.
              </p>
            ) : (
              <div className="mt-10 grid grid-cols-1 items-start gap-5 sm:grid-cols-2 lg:gap-6">
                {shown.map((item, idx) => (
                  <motion.div
                    key={`${filter}-${item.id}`}
                    className={cn('flex', isFeatureSlot(idx) && 'sm:col-span-2')}
                    {...enter(idx)}
                  >
                    <WorkCard item={item} idx={idx} />
                  </motion.div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* live in-site preview of delivered websites (opened by the cards) */}
      <SitePreviewModal />
    </section>
  )
}
