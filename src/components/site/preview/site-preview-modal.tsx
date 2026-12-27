'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * SITE PREVIEW MODAL — live in-site preview of a delivered website
 * ─────────────────────────────────────────────────────────────────────────────
 * Opened by WORK/portfolio cards via the useSitePreview store. Renders the
 * client's real site inside an iframe "browser window" with a mono chrome bar
 * (title · live URL · OPEN LIVE SITE ↗ · close). Sites that refuse embedding
 * (X-Frame-Options / CSP frame-ancestors — probed server-side on save) fall
 * back to their real screenshot + a large open-live-site CTA. Esc closes;
 * the page behind is scroll-locked; focus starts on the close button.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { ArrowUpRight, X } from 'lucide-react'
import { isEmbedUrl } from '@/lib/embeds'
import { useSitePreview } from './site-preview-store'

function isHiddenHost(url: string): boolean {
  return /(^|[./:@])(space-z\.ai|z\.ai|z-ai\.com)(\/|:|$|\?)/i.test(url)
}

export function SitePreviewModal() {
  const { open, target, closePreview } = useSitePreview()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [frameKey, setFrameKey] = useState(0)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePreview()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, closePreview])

  if (!open || !target) return null

  const hideHost = isHiddenHost(target.url)
  const prettyUrl = hideHost
    ? 'Live website preview'
    : target.url.replace(/^https?:\/\//, '').replace(/\/$/, '')
  // Official embed players (YouTube / Instagram / Vimeo) are iframe-friendly
  // by design — always live-preview them, whatever older rows may say.
  const liveFrame = target.embeddable || isEmbedUrl(target.url)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${target.title}`}
      data-testid="site-preview-modal"
      className="fixed inset-0 z-[70] flex flex-col bg-black/90 backdrop-blur-md"
    >
      {/* click-away layer — only around/below the window, not the frame itself */}
      <button
        type="button"
        aria-label="Close preview"
        onClick={closePreview}
        className="absolute inset-0 h-full w-full cursor-default"
      />

      {/* ── the "browser window" ─────────────────────────────────────────── */}
      <div
        className="relative z-10 mx-auto flex h-full w-full max-w-[1440px] flex-col border border-white/20 bg-black p-4 sm:p-6 lg:p-8"
        role="presentation"
      >
        {/* chrome bar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-white/15 pb-4">
          <span aria-hidden="true" className="font-dharma text-sm leading-none text-white/40">+</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-dharma text-lg leading-tight sm:text-xl">{target.title}</p>
            <p className="mono-label truncate text-white/45">{prettyUrl}</p>
          </div>
          {!hideHost && (
            <a
              href={target.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mono-label inline-flex min-h-11 items-center gap-2 border border-white bg-white px-4 text-[0.62rem] text-black transition-colors duration-300 hover:bg-transparent hover:text-white"
            >
              Open live site
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={closePreview}
            aria-label="Close preview (Esc)"
            data-testid="site-preview-close"
            className="inline-flex min-h-11 min-w-11 items-center justify-center border border-white/25 text-white/80 transition-colors duration-300 hover:border-white hover:text-white"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* the live frame — or the honest fallback for embed-blocking sites */}
        <div className="relative mt-4 flex-1 overflow-hidden border border-white/10 bg-white">
          {liveFrame ? (
            <iframe
              key={frameKey}
              src={target.url}
              title={`${target.title} — live preview`}
              className="h-full w-full"
              allow="fullscreen; autoplay; clipboard-write"
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : (
            <div className="relative h-full w-full">
              {target.thumbUrl ? (
                <Image
                  src={target.thumbUrl}
                  alt={`${target.title} — site screenshot`}
                  fill
                  sizes="100vw"
                  className="object-cover object-top"
                  priority
                />
              ) : (
                <div className="absolute inset-0 bg-black" />
              )}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black/70 px-6 text-center">
                <p className="mono-label text-white/60">PREVIEW SCREENSHOT</p>
                <p className="max-w-md text-pretty text-sm leading-relaxed text-white/70 sm:text-base">
                  {hideHost
                    ? 'Interactive preview is unavailable for this site — showing captured showcase view.'
                    : `${prettyUrl} refuses to be framed by other sites — open it live in a new tab.`}
                </p>
                {/* YouTube/Instagram homepages can't be framed, but their
                    videos can — point the user to the fix instead of a wall */}
                {/youtube\.com|instagram\.com|vimeo\.com/i.test(target.url) && (
                  <p className="mono-label max-w-md text-[0.62rem] leading-relaxed text-white/55">
                    TIP — USE A SPECIFIC VIDEO LINK (e.g. youtube.com/watch?v=…) AND IT WILL
                    LIVE-PLAY RIGHT HERE, EMBEDDED.
                  </p>
                )}
                {!hideHost && (
                  <a
                    href={target.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mono-label inline-flex min-h-12 items-center gap-2 border border-white bg-white px-7 text-[0.72rem] text-black transition-colors duration-300 hover:bg-black hover:text-white"
                  >
                    Open live site
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <p className="mono-label mt-3 flex items-center justify-between gap-4 text-white/40">
          <span>LIVE PREVIEW — RENDERED INSIDE ASTA</span>
          <button
            type="button"
            onClick={() => setFrameKey(k => k + 1)}
            className="transition-colors duration-300 hover:text-white"
          >
            RELOAD FRAME
          </button>
        </p>
      </div>
    </div>
  )
}
