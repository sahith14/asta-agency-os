'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * SITE PREVIEW MODAL — polished embedded live website preview inside ASTA
 * ─────────────────────────────────────────────────────────────────────────────
 * Used for every website portfolio item (existing and newly added).
 * Video cards play inline and never use this modal.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, Lock, Monitor, RotateCw, Smartphone, Tablet, X } from 'lucide-react'
import { isEmbedUrl } from '@/lib/embeds'
import { cn } from '@/lib/utils'
import { useSitePreview, type SitePreviewTarget } from './site-preview-store'

type DeviceMode = 'desktop' | 'tablet' | 'mobile'
type ZoomMode = 'fit' | '50' | '75' | '90' | '100'
type LoadStatus = 'loading' | 'loaded' | 'blocked' | 'timeout'

const DEVICE_CONFIG: Record<DeviceMode, { label: string; widthPx: number | null; heightPx: number }> = {
  desktop: { label: 'Desktop', widthPx: null, heightPx: 0 },
  tablet: { label: 'Tablet', widthPx: 768, heightPx: 1024 },
  mobile: { label: 'Mobile', widthPx: 390, heightPx: 844 },
}

const ZOOM_OPTIONS: Array<{ value: ZoomMode; label: string }> = [
  { value: 'fit', label: '100% (Fit)' },
  { value: '50', label: '50%' },
  { value: '75', label: '75%' },
  { value: '90', label: '90%' },
  { value: '100', label: '100%' },
]

function PreviewSession({
  target,
  onClose,
}: {
  target: SitePreviewTarget
  onClose: () => void
}) {
  const reduced = useReducedMotion()
  const closeRef = useRef<HTMLButtonElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  const liveFrame = target.embeddable || isEmbedUrl(target.url)

  const [device, setDevice] = useState<DeviceMode>('desktop')
  const [zoom, setZoom] = useState<ZoomMode>('fit')
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false)
  const [frameKey, setFrameKey] = useState(0)
  const [status, setStatus] = useState<LoadStatus>(liveFrame ? 'loading' : 'blocked')
  const [stageSize, setStageSize] = useState({ width: 1200, height: 680 })
  const zoomMenuRef = useRef<HTMLDivElement>(null)

  // Close zoom popover on outside click
  useEffect(() => {
    if (!zoomMenuOpen) return
    const onDown = (e: MouseEvent) => {
      if (zoomMenuRef.current && !zoomMenuRef.current.contains(e.target as Node)) {
        setZoomMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [zoomMenuOpen])

  // Timeout fallback if an embedded site hangs or silently refuses framing
  useEffect(() => {
    if (!liveFrame || status !== 'loading') return
    const timer = window.setTimeout(() => {
      setStatus(cur => (cur === 'loading' ? 'timeout' : cur))
    }, 15000)
    return () => window.clearTimeout(timer)
  }, [liveFrame, status, frameKey])

  // Track stage dimensions for responsive Fit-to-screen scaling
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => {
      const rect = el.getBoundingClientRect()
      setStageSize({ width: Math.max(200, rect.width), height: Math.max(200, rect.height) })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Scroll lock, Escape key, focus management & restore
  useEffect(() => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 20)

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)

    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      returnFocusRef.current?.focus?.()
      returnFocusRef.current = null
    }
  }, [onClose])

  const handleReload = useCallback(() => {
    if (!liveFrame) {
      setStatus('blocked')
      return
    }
    setStatus('loading')
    setFrameKey(k => k + 1)
  }, [liveFrame])

  // Compute actual viewport dimensions & scale so Tablet / Mobile fit 100%
  // top-to-bottom and left-to-right inside the stage in "Fit" mode (zero outer scroll).
  const padX = device === 'desktop' ? 0 : 40
  const padY = device === 'desktop' ? 0 : 32
  const availW = Math.max(200, stageSize.width - padX)
  const availH = Math.max(240, stageSize.height - padY)
  const logicalWidth = DEVICE_CONFIG[device].widthPx ?? availW
  const logicalHeight =
    device === 'desktop' ? Math.round(stageSize.height) : DEVICE_CONFIG[device].heightPx

  const numericScale =
    zoom === 'fit'
      ? device === 'desktop'
        ? 1
        : Math.min(1, availW / logicalWidth, availH / logicalHeight)
      : Number(zoom) / 100

  const displayWidth = Math.round(logicalWidth * numericScale)
  const innerHeight =
    device === 'desktop'
      ? Math.round(stageSize.height / numericScale)
      : logicalHeight
  const displayHeight =
    device === 'desktop'
      ? Math.round(stageSize.height)
      : Math.round(logicalHeight * numericScale)

  const headerMeta = [target.categoryLabel, target.divisionLabel].filter(Boolean).join(' / ') || 'WEBSITES / WEB & DIGITAL'

  const statusText =
    status === 'loaded'
      ? 'LIVE PREVIEW · RENDERED INSIDE ASTA'
      : status === 'loading'
        ? 'LOADING WEBSITE PREVIEW…'
        : status === 'timeout'
          ? 'PREVIEW TAKING LONGER THAN USUAL'
          : 'PREVIEW UNAVAILABLE · EMBEDDING RESTRICTED'

  const statusDotClass =
    status === 'loaded'
      ? 'bg-emerald-400'
      : status === 'loading'
        ? 'bg-white/75 animate-pulse'
        : 'bg-rose-400'

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Live website preview — ${target.title}`}
      data-testid="site-preview-modal"
      initial={reduced ? undefined : { opacity: 0 }}
      animate={reduced ? undefined : { opacity: 1 }}
      exit={reduced ? undefined : { opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/82 p-2 backdrop-blur-md sm:p-4"
      onClick={onClose}
    >
      {/* ── Main modal frame (~94vw × 92vh, max 1600px) ─────────────────── */}
      <motion.div
        initial={reduced ? undefined : { opacity: 0, scale: 0.97, y: 12 }}
        animate={reduced ? undefined : { opacity: 1, scale: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        onClick={e => e.stopPropagation()}
        className="flex h-[92svh] w-[96vw] max-w-[1600px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0a0a0c] text-white shadow-[0_32px_96px_rgba(0,0,0,0.85)] sm:w-[94vw]"
      >
        {/* A. PROJECT HEADER */}
        <header className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="truncate font-dharma text-2xl font-bold uppercase leading-none tracking-[0.02em] text-white sm:text-[1.9rem]">
                {target.title}
              </h2>
              <span aria-hidden="true" className="hidden h-3.5 w-px bg-white/25 sm:inline-block" />
              <span className="truncate text-[0.65rem] font-medium uppercase tracking-[0.18em] text-white/55">
                {headerMeta}
              </span>
            </div>
            <p className="mt-1 text-[0.6rem] font-medium uppercase tracking-[0.24em] text-white/40">
              Live Website Preview
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close preview (Esc)"
            data-testid="site-preview-close"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/[0.03] text-white/80 transition-colors hover:border-white/45 hover:bg-white/[0.08] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </header>

        {/* B. PREVIEW TOOLBAR */}
        <div
          style={{ fontFamily: 'var(--font-manrope), Manrope, ui-sans-serif, system-ui, sans-serif' }}
          className="flex flex-wrap items-center gap-2.5 border-b border-white/10 bg-[#0d0d10] px-4 py-2.5 text-xs normal-case tracking-normal sm:gap-3 sm:px-6"
        >
          {/* Device Switcher */}
          <div
            role="group"
            aria-label="Device preview size"
            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-black/50 p-1"
          >
            {([
              { id: 'desktop' as DeviceMode, icon: Monitor, label: 'Desktop' },
              { id: 'tablet' as DeviceMode, icon: Tablet, label: 'Tablet' },
              { id: 'mobile' as DeviceMode, icon: Smartphone, label: 'Mobile' },
            ]).map(item => {
              const active = device === item.id
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDevice(item.id)}
                  aria-pressed={active}
                  data-testid={`preview-device-${item.id}`}
                  style={{ fontFamily: 'var(--font-manrope), Manrope, ui-sans-serif, system-ui, sans-serif' }}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium normal-case tracking-normal transition-colors sm:px-3',
                    active
                      ? 'bg-white text-black'
                      : 'text-white/65 hover:bg-white/[0.08] hover:text-white',
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              )
            })}
          </div>

          <span aria-hidden="true" className="hidden h-5 w-px bg-white/12 sm:inline-block" />

          {/* Reload */}
          <button
            type="button"
            onClick={handleReload}
            data-testid="preview-reload"
            aria-label="Reload preview"
            title="Reload preview"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-white/75 transition-colors hover:border-white/40 hover:text-white"
          >
            <RotateCw className={cn('h-4 w-4', status === 'loading' && 'animate-spin')} aria-hidden="true" />
          </button>

          <span aria-hidden="true" className="hidden h-5 w-px bg-white/12 sm:inline-block" />

          {/* Zoom selector — custom monochrome popover (zero native select quirks) */}
          <div ref={zoomMenuRef} className="relative">
            <button
              type="button"
              data-testid="preview-zoom"
              aria-haspopup="listbox"
              aria-expanded={zoomMenuOpen}
              onClick={() => setZoomMenuOpen(o => !o)}
              style={{ fontFamily: 'var(--font-manrope), Manrope, ui-sans-serif, system-ui, sans-serif' }}
              className="inline-flex h-10 min-w-[116px] items-center justify-between gap-2 rounded-lg border border-white/15 bg-[#121216] px-3 text-xs font-medium normal-case tracking-normal text-white/90 transition-colors hover:border-white/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
            >
              <span>{ZOOM_OPTIONS.find(o => o.value === zoom)?.label ?? '100% (Fit)'}</span>
              <ChevronDown
                className={cn('h-3.5 w-3.5 text-white/55 transition-transform', zoomMenuOpen && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
            {zoomMenuOpen && (
              <div
                role="listbox"
                aria-label="Preview zoom"
                className="absolute left-0 top-full z-40 mt-1.5 w-36 overflow-hidden rounded-lg border border-white/15 bg-[#121216] py-1 shadow-[0_16px_40px_rgba(0,0,0,0.75)]"
              >
                {ZOOM_OPTIONS.map(opt => {
                  const selected = zoom === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      data-testid={`preview-zoom-${opt.value}`}
                      onClick={() => { setZoom(opt.value); setZoomMenuOpen(false) }}
                      style={{ fontFamily: 'var(--font-manrope), Manrope, ui-sans-serif, system-ui, sans-serif' }}
                      className={cn(
                        'flex w-full items-center justify-between px-3 py-2 text-left text-xs normal-case tracking-normal transition-colors',
                        selected
                          ? 'bg-white text-black font-medium'
                          : 'text-white/80 hover:bg-white/10 hover:text-white',
                      )}
                    >
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Status pill */}
          <div className="hidden min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/10 bg-black/45 px-3.5 py-2.5 text-xs text-white/55 md:flex">
            <Lock className="h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden="true" />
            <span className="truncate">
              {status === 'blocked' ? 'Preview unavailable — embedding restricted' : 'Preview rendered inside ASTA'}
            </span>
          </div>
        </div>

        {/* C. WEBSITE PREVIEW STAGE */}
        <div
          ref={stageRef}
          className={cn(
            'relative flex-1 bg-[#060608]',
            zoom === 'fit' ? 'overflow-hidden' : 'overflow-auto',
          )}
        >
          {liveFrame ? (
            <div
              className={cn(
                'flex w-full justify-center',
                device === 'desktop' && zoom === 'fit'
                  ? 'h-full items-stretch p-0'
                  : zoom === 'fit'
                    ? 'h-full items-center p-4'
                    : 'min-h-full items-start p-4 sm:p-6',
              )}
            >
              <div
                data-testid="preview-viewport-frame"
                data-device={device}
                data-logical-width={device === 'desktop' ? '100%' : String(logicalWidth)}
                style={{
                  width: device === 'desktop' && zoom === 'fit' ? '100%' : `${displayWidth}px`,
                  height: device === 'desktop' && zoom === 'fit' ? `${Math.round(stageSize.height)}px` : `${displayHeight}px`,
                }}
                className={cn(
                  'relative shrink-0 overflow-hidden bg-white',
                  device !== 'desktop' && 'rounded-2xl border border-white/20 shadow-[0_24px_64px_rgba(0,0,0,0.75)]',
                )}
              >
                {/* Loading skeleton overlay */}
                {status === 'loading' && (
                  <div
                    data-testid="preview-loading-skeleton"
                    className="absolute inset-0 z-10 flex flex-col gap-4 bg-[#101014] p-6"
                  >
                    <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
                      <div className="h-5 w-32 animate-pulse rounded bg-white/10" />
                      <div className="flex gap-2">
                        <div className="h-4 w-14 animate-pulse rounded bg-white/10" />
                        <div className="h-4 w-14 animate-pulse rounded bg-white/10" />
                        <div className="h-4 w-14 animate-pulse rounded bg-white/10" />
                      </div>
                    </div>
                    <div className="mt-6 space-y-3">
                      <div className="h-10 w-2/3 max-w-md animate-pulse rounded bg-white/10" />
                      <div className="h-4 w-1/2 max-w-sm animate-pulse rounded bg-white/5" />
                    </div>
                    <div className="mt-4 flex-1 animate-pulse rounded-xl bg-white/[0.04]" />
                  </div>
                )}

                {/* Timeout / silent block overlay */}
                {status === 'timeout' && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/88 px-6 text-center">
                    <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-white/55">
                      Preview unavailable or slow to respond
                    </p>
                    <p className="max-w-md text-sm leading-relaxed text-white/70">
                      The website did not finish loading inside the preview frame. It may be slow or restricting embedded viewing.
                    </p>
                    <button
                      type="button"
                      onClick={handleReload}
                      className="inline-flex h-10 items-center gap-2 rounded-lg border border-white bg-white px-5 text-xs font-semibold uppercase tracking-[0.14em] text-black transition-colors hover:bg-transparent hover:text-white"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry preview
                    </button>
                  </div>
                )}

                {/* Embedded sandboxed iframe — no allow-top-navigation or allow-popups */}
                <iframe
                  key={`${target.url}::${frameKey}`}
                  src={target.url}
                  title={`${target.title} — live website preview`}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
                  allow="fullscreen"
                  referrerPolicy="no-referrer-when-downgrade"
                  onLoad={() => setStatus('loaded')}
                  onError={() => setStatus('blocked')}
                  style={
                    device === 'desktop' && zoom === 'fit'
                      ? { width: '100%', height: '100%' }
                      : {
                          width: `${logicalWidth}px`,
                          height: `${innerHeight}px`,
                          transform: `scale(${numericScale})`,
                          transformOrigin: 'top left',
                        }
                  }
                  className="block border-0 bg-white"
                />
              </div>
            </div>
          ) : (
            /* Embed-blocked / non-embeddable honest fallback */
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0a0a0c]">
              {target.thumbUrl && (
                <Image
                  src={target.thumbUrl}
                  alt={`${target.title} — website screenshot`}
                  fill
                  sizes="100vw"
                  className="object-cover object-top opacity-35"
                  priority
                />
              )}
              <div className="relative z-10 flex max-w-md flex-col items-center gap-4 rounded-2xl border border-white/15 bg-black/82 px-7 py-8 text-center backdrop-blur-sm">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/75">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-white/55">
                  Preview unavailable
                </p>
                <p className="text-sm leading-relaxed text-white/75">
                  This website restricts in-site embedding through its browser security headers. Showing the captured showcase preview instead.
                </p>
                <button
                  type="button"
                  onClick={handleReload}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/25 px-4 text-xs font-medium text-white/85 transition-colors hover:border-white hover:text-white"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Check again
                </button>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER STATUS STRIP */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0a0a0c] px-4 py-2.5 text-[0.62rem] font-medium uppercase tracking-[0.18em] text-white/50 sm:px-6">
          <div className="flex items-center gap-2" data-testid="preview-status">
            <span className={cn('h-2 w-2 rounded-full', statusDotClass)} aria-hidden="true" />
            <span>{statusText}</span>
          </div>
          <span className="tabular-nums text-white/40">
            {device === 'desktop' ? 'FULL WIDTH' : `${logicalWidth}px`} · {Math.round(numericScale * 100)}%
          </span>
        </footer>
      </motion.div>
    </motion.div>
  )
}

export function SitePreviewModal() {
  const { open, target, closePreview } = useSitePreview()

  return (
    <AnimatePresence>
      {open && target && (
        <PreviewSession key={target.url} target={target} onClose={closePreview} />
      )}
    </AnimatePresence>
  )
}
