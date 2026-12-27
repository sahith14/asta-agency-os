'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MONO HEADER — homepage-only navigation chrome (task MONO-1)
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure black-and-white cinematic navigation for the redesigned home page.
 * Transparent over the hero at scroll-top; on scroll it condenses into a
 * blurred near-black bar with a white/10 hairline. Rendered BY SiteHeader
 * (which delegates on pathname === '/'); every other page keeps the original
 * light editorial header untouched.
 *
 *  LEFT     monolith mark, recoloured silver/white, + ASTA wordmark
 *  CENTER   Home / About / Services / Work / Contact (desktop, absolute)
 *  RIGHT    white pill "Open ASTA Portal ↗" → /login (auth route unchanged)
 *  MOBILE   logo + hamburger → fullscreen near-black overlay menu with
 *           oversized links, mono indices and the portal button at the bottom
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { Cinzel } from 'next/font/google'
import { cn } from '@/lib/utils'
import { site } from '@/lib/site-content'

const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['500', '600'],
  display: 'swap',
})

const MONO_NAV = [
  { href: '/', label: 'Home' },
  { href: '/portfolio', label: 'Work' },
  { href: '/services', label: 'Services' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
]

const MOBILE_DRAWER_NAV = [
  { href: '/', label: 'Home' },
  { href: '/portfolio', label: 'Work' },
  { href: '/services', label: 'Services' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
]

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Official ASTA white logo mark (transparent PNG extracted from brand master). */
function MonoMark({ className }: { className?: string }) {
  return (
    <img
      src="/images/site/asta-logo-white.png"
      alt=""
      aria-hidden="true"
      className={cn('w-auto shrink-0 object-contain', className)}
    />
  )
}

export function MonoHeader() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const navRef = useRef<HTMLElement | null>(null)
  const bubbleRef = useRef<HTMLSpanElement | null>(null)
  const sheenRef = useRef<HTMLSpanElement | null>(null)
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([])

  const activeIdx = MONO_NAV.findIndex(item => isActive(pathname, item.href))

  const moveBubbleTo = useCallback((idx: number | null, instant = false) => {
    const bubble = bubbleRef.current
    if (!bubble) return
    if (idx === null || idx < 0 || !itemRefs.current[idx]) {
      bubble.style.opacity = '0'
      return
    }
    const el = itemRefs.current[idx]!
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    bubble.style.transition =
      instant || prefersReduced
        ? 'none'
        : 'transform 340ms cubic-bezier(0.22, 1.12, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease'
    bubble.style.width = `${el.offsetWidth}px`
    bubble.style.transform = `translate3d(${el.offsetLeft}px, 0, 0)`
    bubble.style.opacity = '1'
  }, [])

  useLayoutEffect(() => {
    moveBubbleTo(hoverIdx !== null ? hoverIdx : activeIdx, false)
  }, [activeIdx, hoverIdx, pathname, moveBubbleTo])

  useEffect(() => {
    moveBubbleTo(activeIdx, true)
    const onResize = () => moveBubbleTo(activeIdx, true)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [activeIdx, moveBubbleTo])

  function onNavPointerMove(e: PointerEvent<HTMLElement>) {
    const nav = navRef.current
    const sheen = sheenRef.current
    if (!nav || !sheen) return
    const rect = nav.getBoundingClientRect()
    const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100))
    sheen.style.background = `radial-gradient(110px circle at ${pct}% 50%, rgba(255,255,255,0.2), transparent 68%)`
    sheen.style.opacity = '1'
  }

  function onNavPointerLeave() {
    setHoverIdx(null)
    if (sheenRef.current) sheenRef.current.style.opacity = '0'
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  /* Body scroll lock + Escape closes the mobile overlay */
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open])

  return (
    <>
      <header
        data-testid="mono-header"
        className={cn(
          'site-mono fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,box-shadow] duration-500',
          scrolled || open
            ? 'border-b border-white/10 bg-black/92 backdrop-blur-sm'
            : 'border-b border-transparent bg-transparent'
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
          {/* LEFT — monochrome monolith logo */}
          <Link
            href="/"
            className="group flex shrink-0 items-center gap-3"
            aria-label={`${site.company.name} home`}
          >
            <MonoMark className="h-[22px] sm:h-[24px]" />
            <span
              className={cn(
                cinzel.className,
                'inline-block origin-left scale-x-[1.1] text-[0.94rem] font-medium uppercase tracking-[0.12em] text-white',
              )}
            >
              {site.company.name}
            </span>
          </Link>

          {/* CENTER — butter-smooth GPU-sliding Liquid Glass nav capsule */}
          <nav
            ref={navRef}
            aria-label="Main"
            data-testid="desktop-glass-nav"
            onPointerMove={onNavPointerMove}
            onPointerLeave={onNavPointerLeave}
            style={{ fontFamily: 'var(--font-manrope), Manrope, ui-sans-serif, system-ui, sans-serif' }}
            className="pointer-events-auto absolute left-1/2 hidden -translate-x-1/2 items-center overflow-hidden rounded-full border border-white/18 bg-[rgba(20,20,26,0.58)] p-1 shadow-[0_10px_30px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl backdrop-saturate-[170%] lg:flex"
          >
            {/* Top specular sheen hairline */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
            />
            {/* Cursor-tracking liquid-glass highlight */}
            <span
              ref={sheenRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full opacity-0 transition-opacity duration-200"
            />
            {/* Single persistent GPU-sliding glass bubble (zero layoutId distortion) */}
            <span
              ref={bubbleRef}
              aria-hidden="true"
              style={{ willChange: 'transform, width' }}
              className="pointer-events-none absolute bottom-1 left-0 top-1 rounded-full border border-white/28 bg-[linear-gradient(180deg,rgba(255,255,255,0.25)_0%,rgba(255,255,255,0.09)_100%)] opacity-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.48),0_4px_12px_rgba(0,0,0,0.28)]"
            />
            {MONO_NAV.map((l, idx) => {
              const active = activeIdx === idx
              const highlighted = hoverIdx !== null ? hoverIdx === idx : active
              return (
                <Link
                  key={l.href}
                  ref={el => { itemRefs.current[idx] = el }}
                  href={l.href}
                  aria-current={active ? 'page' : undefined}
                  onPointerEnter={() => setHoverIdx(idx)}
                  className={cn(
                    'relative z-10 inline-flex items-center justify-center rounded-full px-4 py-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] outline-none transition-[color,transform] duration-200 active:scale-95 focus-visible:ring-2 focus-visible:ring-white/60',
                    highlighted ? 'text-white scale-[1.03]' : 'text-white/62 hover:text-white',
                  )}
                >
                  {l.label}
                </Link>
              )
            })}
          </nav>

          {/* RIGHT — minimal portal link + hamburger */}
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              data-testid="header-portal"
              className="hidden items-center gap-1.5 font-dharma text-[0.9rem] font-bold uppercase tracking-[0.09em] text-white/90 transition-colors duration-300 hover:text-white sm:inline-flex"
            >
              Open ASTA Portal
              <ArrowUpRight className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setOpen(v => !v)}
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              className="flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 lg:hidden"
            >
              {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile — fullscreen near-black overlay with oversized white links */}
      {open && (
        <div
          className="site-mono fixed inset-0 z-40 bg-[#050505] text-white lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          {/* atmospheric white glow, transform/opacity only */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 top-1/4 h-72 w-72 rounded-full bg-white/[0.06] blur-3xl"
          />
          <nav aria-label="Mobile" className="relative flex h-full flex-col justify-center px-8 pb-24">
            {MOBILE_DRAWER_NAV.map((l, i) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(pathname, l.href) ? 'page' : undefined}
                className={cn(
                  'flex items-baseline gap-4 border-b border-white/10 py-4 text-3xl font-light tracking-tight transition-colors duration-300',
                  isActive(pathname, l.href) ? 'text-white' : 'text-white/55'
                )}
              >
                <span className="mono-label text-[0.6rem] text-white/40">
                  {String(i + 1).padStart(2, '0')}
                </span>
                {l.label}
              </Link>
            ))}
            <div className="mt-10">
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                data-testid="header-portal-mobile"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-6 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-black"
              >
                Open ASTA Portal
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </nav>
        </div>
      )}
    </>
  )
}
