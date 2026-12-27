'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * PORTFOLIO CARD — one archive piece on /portfolio (client island)
 * ─────────────────────────────────────────────────────────────────────────────
 * Same interactive rules as the home WORK grid:
 *  · video pieces play INLINE — Instagram-style autoplay muted loop with a
 *    sound toggle (LoopingVideo), looping for as long as the card is visible;
 *  · website pieces open a LIVE IN-SITE PREVIEW (SitePreviewModal via the
 *    useSitePreview store) and keep their honest external "visit site" link.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import Image from 'next/image'
import { ExternalLink, Film, Globe } from 'lucide-react'
import { LoopingVideo } from '@/components/site/preview/looping-video'
import { useSitePreview } from '@/components/site/preview/site-preview-store'

export interface PortfolioCardItem {
  id: string
  title: string
  categoryLabel: string
  summary: string
  division: string
  featured: boolean
  isVideo: boolean
  mediaUrl: string | null
  thumbOk: boolean
  thumbnailUrl: string | null
  projectUrl: string | null
  embeddable: boolean
}

export function PortfolioCard({ item, index }: { item: PortfolioCardItem; index: number }) {
  const openPreview = useSitePreview(s => s.openPreview)
  const thumbSrc = item.thumbOk && item.thumbnailUrl ? item.thumbnailUrl : null

  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden border border-white/10 transition-[border-color,box-shadow] duration-500 hover:border-white/30 hover:shadow-[0_0_44px_-14px_rgba(255,255,255,0.3)]">
      {/* Videos render at their own uploaded ratio (LoopingVideo sizes its own
          box); images keep the uniform 4:3 archive frame. */}
      <div
        className={`relative w-full overflow-hidden border-b border-white/10 ${
          item.isVideo && item.mediaUrl ? 'bg-black' : 'aspect-[4/3] bg-white/[0.02]'
        }`}
      >
        {item.isVideo && item.mediaUrl ? (
          <LoopingVideo src={item.mediaUrl} title={item.title} poster={thumbSrc} />
        ) : thumbSrc ? (
          <Image
            src={thumbSrc}
            alt={`${item.title} — ${item.categoryLabel}`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 31vw"
            className="work-media object-cover transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white/[0.06] via-transparent to-white/[0.03] text-white/35">
            {item.division === 'VIDEO' ? (
              <Film className="h-8 w-8" strokeWidth={1.2} aria-hidden="true" />
            ) : (
              <Globe className="h-8 w-8" strokeWidth={1.2} aria-hidden="true" />
            )}
          </div>
        )}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
        <div className="absolute left-4 top-4 flex gap-2">
          {item.isVideo && item.mediaUrl && (
            <span className="mono-label inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/55 px-3 py-1.5 text-[0.55rem] text-white/85 backdrop-blur-sm">
              <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              Looping video
            </span>
          )}
        </div>
        <div className="absolute right-4 top-4 flex gap-2">
          {item.featured && (
            <span className="mono-label rounded-full border border-white/60 bg-white px-3 py-1.5 text-[0.55rem] text-black">
              Featured
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="mono-label text-[0.55rem] text-white/50">
            TAG: {item.categoryLabel}
          </p>
          <p className="mono-label text-[0.55rem] text-white/35">
            {String(index + 1).padStart(2, '0')}
          </p>
        </div>
        <h2 className="mt-3.5 text-lg font-light leading-snug tracking-[-0.01em] sm:text-[1.2rem]">
          {item.title}
        </h2>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-white/50">{item.summary}</p>

        <div className="mt-5 flex flex-wrap gap-5 border-t border-white/10 pt-4">
          {item.projectUrl && /^https?:\/\//i.test(item.projectUrl) && (
            <>
              <button
                type="button"
                onClick={() =>
                  openPreview({
                    title: item.title,
                    url: item.projectUrl as string,
                    embeddable: item.embeddable,
                    categoryLabel: item.categoryLabel,
                    divisionLabel: item.division === 'VIDEO' ? 'Video' : 'Web & Digital',
                    thumbUrl: thumbSrc,
                  })
                }
                data-testid="portfolio-preview-link"
                className="inline-flex items-center gap-1.5 text-[0.72rem] font-medium uppercase tracking-[0.16em] text-white/75 transition-colors duration-300 hover:text-white"
              >
                Preview
                <span aria-hidden="true" className="mono-label text-[0.55rem] text-white/40">IN-SITE</span>
              </button>
              {!/(^|[./:@])(space-z\.ai|z\.ai|z-ai\.com)(\/|:|$|\?)/i.test(item.projectUrl) && (
                <a
                  href={item.projectUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex items-center gap-1.5 text-[0.72rem] font-medium uppercase tracking-[0.16em] text-white/75 transition-colors duration-300 hover:text-white"
                >
                  Visit site
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </>
          )}
          {item.isVideo && item.mediaUrl && (
            <p className="mono-label flex items-center gap-2 text-[0.55rem] text-white/45">
              AUTOPLAY · LOOP · TAP FOR SOUND
            </p>
          )}
        </div>
      </div>
    </article>
  )
}
