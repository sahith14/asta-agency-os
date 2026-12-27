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
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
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

/** Silver monolith bar — the shared mark recoloured to pure greys. */
function MonoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('relative flex items-stretch overflow-hidden rounded-[3px]', className)}
    >
      <span
        className="h-full w-full"
        style={{
          background:
            'linear-gradient(105deg, #f5f5f5 0%, #6a6a6a 32%, #e8e8e8 50%, #4a4a4a 70%, #d4d4d4 100%)',
        }}
      />
      <span className="absolute inset-y-0 right-0 w-[2px] bg-white/90" />
    </span>
  )
}

export function MonoHeader() {
  const pathname = usePathname()
  const reduced = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [hoverHref, setHoverHref] = useState<string | null>(null)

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
            className="group flex shrink-0 items-center gap-2.5"
            aria-label={`${site.company.name} home`}
          >
            <MonoMark className="h-7 w-[14px] shadow-[0_0_16px_rgba(255,255,255,0.16)]" />
            <span
              className={cn(
                cinzel.className,
                'inline-block origin-left scale-x-[1.1] text-[0.94rem] font-medium uppercase tracking-[0.12em] text-white',
              )}
            >
              {site.company.name}
            </span>
          </Link>

          {/* CENTER — iPhone Liquid Glass floating capsule nav (exact order) */}
          <nav
            aria-label="Main"
            data-testid="desktop-glass-nav"
            onPointerLeave={() => setHoverHref(null)}
            style={{ fontFamily: 'var(--font-manrope), Manrope, ui-sans-serif, system-ui, sans-serif' }}
            className="pointer-events-auto absolute left-1/2 hidden -translate-x-1/2 items-center gap-0.5 rounded-full border border-white/18 bg-[rgba(22,22,28,0.52)] p-1 shadow-[0_10px_32px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl backdrop-saturate-[180%] lg:flex"
          >
            {/* Subtle top liquid-glass sheen hairline */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
            />
            {MONO_NAV.map(l => {
              const active = isActive(pathname, l.href)
              const lifted = hoverHref !== null ? hoverHref === l.href : active
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? 'page' : undefined}
                  onPointerEnter={() => setHoverHref(l.href)}
                  className={cn(
                    'relative inline-flex items-center justify-center rounded-full px-4 py-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-white/60',
                    lifted ? 'text-white' : 'text-white/62 hover:text-white',
                  )}
                >
                  {lifted && (
                    <motion.span
                      layoutId="asta-desktop-glass-bubble"
                      transition={
                        reduced
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }
                      }
                      aria-hidden="true"
                      className={cn(
                        'pointer-events-none absolute inset-0 rounded-full border',
                        active && hoverHref === null
                          ? 'border-white/28 bg-[linear-gradient(180deg,rgba(255,255,255,0.24)_0%,rgba(255,255,255,0.08)_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.48),0_4px_14px_rgba(0,0,0,0.28)]'
                          : 'border-white/22 bg-[linear-gradient(180deg,rgba(255,255,255,0.20)_0%,rgba(255,255,255,0.06)_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]',
                      )}
                    />
                  )}
                  <motion.span
                    animate={reduced ? undefined : { scale: lifted ? 1.04 : 1 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 30 }}
                    className="relative z-10"
                  >
                    {l.label}
                  </motion.span>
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
