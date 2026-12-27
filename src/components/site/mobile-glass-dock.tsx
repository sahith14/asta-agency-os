'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MOBILE GLASS DOCK — butter-smooth iOS Liquid Glass floating bottom nav
 * ─────────────────────────────────────────────────────────────────────────────
 * Uses a SINGLE persistent GPU-composited bubble moved via `translate3d`
 * (zero framer-motion layoutId distortion or layout-projection jitter) plus
 * a pointer-tracking specular sheen driven by CSS vars (zero re-renders).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, type TouchEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Home, LayoutGrid, Layers, Sparkles, Mail } from 'lucide-react'
import { cn } from '@/lib/utils'

const DOCK_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/portfolio', label: 'Work', icon: LayoutGrid },
  { href: '/services', label: 'Services', icon: Layers },
  { href: '/about', label: 'About', icon: Sparkles },
  { href: '/contact', label: 'Contact', icon: Mail },
] as const

function isTabActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function MobileGlassDock() {
  const pathname = usePathname()
  const router = useRouter()

  const navRef = useRef<HTMLElement | null>(null)
  const bubbleRef = useRef<HTMLSpanElement | null>(null)
  const sheenRef = useRef<HTMLSpanElement | null>(null)
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([])
  const scrubbingRef = useRef(false)
  const movedRef = useRef(false)
  const startXRef = useRef(0)
  const targetIdxRef = useRef<number | null>(null)

  const activeIdx = Math.max(0, DOCK_ITEMS.findIndex(item => isTabActive(pathname, item.href)))

  const moveBubbleTo = useCallback((idx: number, instant = false) => {
    const bubble = bubbleRef.current
    const el = itemRefs.current[idx]
    if (!bubble || !el) return
    bubble.style.transition = instant
      ? 'none'
      : 'transform 380ms cubic-bezier(0.22, 1.12, 0.36, 1), width 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease'
    bubble.style.width = `${el.offsetWidth}px`
    bubble.style.transform = `translate3d(${el.offsetLeft}px, 0, 0)`
    bubble.style.opacity = '1'
  }, [])

  const updateSheen = useCallback((clientX: number) => {
    const nav = navRef.current
    const sheen = sheenRef.current
    if (!nav || !sheen) return
    const rect = nav.getBoundingClientRect()
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100))
    sheen.style.background = `radial-gradient(120px circle at ${pct}% 50%, rgba(255,255,255,0.22), transparent 68%)`
    sheen.style.opacity = '1'
  }, [])

  useLayoutEffect(() => {
    moveBubbleTo(activeIdx, false)
  }, [activeIdx, pathname, moveBubbleTo])

  useEffect(() => {
    // Snap cleanly on first paint + viewport resizes
    moveBubbleTo(activeIdx, true)
    const onResize = () => moveBubbleTo(activeIdx, true)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [activeIdx, moveBubbleTo])

  function idxAtX(clientX: number): number | null {
    const nav = navRef.current
    if (!nav) return null
    const rect = nav.getBoundingClientRect()
    const rel = (clientX - rect.left) / rect.width
    return Math.min(DOCK_ITEMS.length - 1, Math.max(0, Math.floor(rel * DOCK_ITEMS.length)))
  }

  function onTouchStart(e: TouchEvent<HTMLElement>) {
    const touch = e.touches[0]
    if (!touch) return
    scrubbingRef.current = true
    movedRef.current = false
    startXRef.current = touch.clientX
    targetIdxRef.current = idxAtX(touch.clientX)
    updateSheen(touch.clientX)
  }

  function onTouchMove(e: TouchEvent<HTMLElement>) {
    if (!scrubbingRef.current) return
    const touch = e.touches[0]
    if (!touch) return
    if (Math.abs(touch.clientX - startXRef.current) > 8) movedRef.current = true
    if (!movedRef.current) return

    const nav = navRef.current
    const bubble = bubbleRef.current
    if (!nav || !bubble) return
    const rect = nav.getBoundingClientRect()
    const cellW = (rect.width - 12) / DOCK_ITEMS.length
    const clampedX = Math.max(6, Math.min(rect.width - 6 - cellW, touch.clientX - rect.left - cellW / 2))
    bubble.style.transition = 'none'
    bubble.style.width = `${cellW}px`
    bubble.style.transform = `translate3d(${clampedX}px, 0, 0)`
    targetIdxRef.current = idxAtX(touch.clientX)
    updateSheen(touch.clientX)
  }

  function onTouchEnd() {
    if (!scrubbingRef.current) return
    const didScrub = movedRef.current
    const destIdx = targetIdxRef.current
    scrubbingRef.current = false
    movedRef.current = false
    if (sheenRef.current) sheenRef.current.style.opacity = '0'

    if (didScrub && destIdx !== null) {
      moveBubbleTo(destIdx, false)
      const dest = DOCK_ITEMS[destIdx]
      if (dest && !isTabActive(pathname, dest.href)) {
        router.push(dest.href)
      }
    } else {
      moveBubbleTo(activeIdx, false)
    }
  }

  return (
    <div className="site-mono pointer-events-none fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-50 flex justify-center px-3 lg:hidden">
      <nav
        ref={navRef}
        aria-label="Mobile quick navigation"
        data-testid="mobile-glass-dock"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        style={{ fontFamily: 'var(--font-manrope), Manrope, ui-sans-serif, system-ui, sans-serif' }}
        className="pointer-events-auto relative grid w-full max-w-[400px] select-none grid-cols-5 items-center overflow-hidden rounded-full border border-white/20 bg-[rgba(18,18,22,0.68)] p-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.24),inset_0_-1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl backdrop-saturate-[170%]"
      >
        {/* Specular top rim */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
        />
        {/* Dynamic pointer-follow liquid glass glow */}
        <span
          ref={sheenRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full opacity-0 transition-opacity duration-200"
        />
        {/* Single persistent GPU-sliding glass bubble */}
        <span
          ref={bubbleRef}
          aria-hidden="true"
          style={{ willChange: 'transform, width' }}
          className="pointer-events-none absolute bottom-1.5 left-0 top-1.5 rounded-full border border-white/28 bg-[linear-gradient(180deg,rgba(255,255,255,0.25)_0%,rgba(255,255,255,0.09)_100%)] opacity-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_4px_12px_rgba(0,0,0,0.28)]"
        />

        {DOCK_ITEMS.map((item, idx) => {
          const Icon = item.icon
          const active = activeIdx === idx

          return (
            <Link
              key={item.href}
              ref={el => { itemRefs.current[idx] = el }}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              data-testid={`dock-${item.label.toLowerCase()}`}
              onPointerEnter={e => {
                if (e.pointerType !== 'touch') moveBubbleTo(idx, false)
              }}
              onPointerLeave={e => {
                if (e.pointerType !== 'touch') moveBubbleTo(activeIdx, false)
              }}
              className="relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-full py-2 text-center outline-none transition-transform duration-150 active:scale-90 focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Icon
                className={cn(
                  'h-[18px] w-[18px] transition-colors duration-200',
                  active ? 'text-white' : 'text-white/60',
                )}
                strokeWidth={active ? 2.2 : 1.75}
                aria-hidden="true"
              />
              <span
                className={cn(
                  'text-[10px] font-medium leading-none tracking-[0.01em] normal-case transition-colors duration-200',
                  active ? 'text-white' : 'text-white/58',
                )}
              >
                {item.label}
              </span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
