'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MOBILE GLASS DOCK — iPhone / Instagram-style Liquid Glass floating tab bar
 * ─────────────────────────────────────────────────────────────────────────────
 * Visible only on mobile/tablet (< lg). Uses spring-animated sliding glass
 * bubble (framer-motion layoutId), subtle touch/hover magnification, and
 * respects iOS safe-area-inset-bottom.
 */
import { useState, useRef, type PointerEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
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
  const reduced = useReducedMotion()
  const navRef = useRef<HTMLElement | null>(null)

  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)

  const activeIdx = DOCK_ITEMS.findIndex(item => isTabActive(pathname, item.href))
  const highlightedIdx = hoverIdx !== null ? hoverIdx : activeIdx

  function indexFromClientX(clientX: number): number | null {
    const el = navRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    if (clientX < rect.left || clientX > rect.right) return null
    const rel = (clientX - rect.left) / rect.width
    return Math.min(DOCK_ITEMS.length - 1, Math.max(0, Math.floor(rel * DOCK_ITEMS.length)))
  }

  function onPointerDown(e: PointerEvent<HTMLElement>) {
    if (e.pointerType === 'touch') {
      setDragging(true)
      const idx = indexFromClientX(e.clientX)
      if (idx !== null) setHoverIdx(idx)
    }
  }

  function onPointerMove(e: PointerEvent<HTMLElement>) {
    if (e.pointerType === 'touch' && !dragging) return
    const idx = indexFromClientX(e.clientX)
    if (idx !== null) setHoverIdx(idx)
  }

  function onPointerUp(e: PointerEvent<HTMLElement>) {
    if (e.pointerType === 'touch' && dragging) {
      const idx = indexFromClientX(e.clientX)
      setDragging(false)
      setHoverIdx(null)
      if (idx !== null) {
        const target = DOCK_ITEMS[idx]
        if (target && !isTabActive(pathname, target.href)) {
          router.push(target.href)
        }
      }
    }
  }

  function onPointerLeave() {
    if (!dragging) setHoverIdx(null)
  }

  return (
    <div className="site-mono pointer-events-none fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-50 flex justify-center px-3 lg:hidden">
      <nav
        ref={navRef}
        aria-label="Mobile quick navigation"
        data-testid="mobile-glass-dock"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { setDragging(false); setHoverIdx(null) }}
        onPointerLeave={onPointerLeave}
        style={{ fontFamily: 'var(--font-manrope), Manrope, ui-sans-serif, system-ui, sans-serif' }}
        className="pointer-events-auto relative grid w-full max-w-[400px] touch-none select-none grid-cols-5 items-center rounded-full border border-white/20 bg-[rgba(18,18,22,0.58)] p-1.5 shadow-[0_14px_44px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.24),inset_0_-1px_0_rgba(255,255,255,0.06)] backdrop-blur-2xl backdrop-saturate-[185%]"
      >
        {/* Subtle top liquid-glass sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
        />

        {DOCK_ITEMS.map((item, idx) => {
          const Icon = item.icon
          const active = activeIdx === idx
          const lifted = highlightedIdx === idx

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              data-testid={`dock-${item.label.toLowerCase()}`}
              onPointerEnter={e => {
                if (e.pointerType !== 'touch') setHoverIdx(idx)
              }}
              className="relative flex flex-col items-center justify-center rounded-full py-2 text-center outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {/* Sliding Liquid Glass active/hover bubble */}
              {lifted && (
                <motion.span
                  layoutId="asta-mobile-glass-bubble"
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }
                  }
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute inset-0.5 rounded-full border',
                    active && hoverIdx === null
                      ? 'border-white/28 bg-[linear-gradient(180deg,rgba(255,255,255,0.26)_0%,rgba(255,255,255,0.09)_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_4px_14px_rgba(0,0,0,0.3)]'
                      : 'border-white/22 bg-[linear-gradient(180deg,rgba(255,255,255,0.22)_0%,rgba(255,255,255,0.06)_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.42)]',
                  )}
                />
              )}

              <motion.span
                animate={
                  reduced
                    ? undefined
                    : {
                        scale: lifted ? 1.1 : 1,
                        y: lifted ? -1 : 0,
                      }
                }
                transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                whileTap={reduced ? undefined : { scale: 0.9 }}
                className="relative z-10 flex flex-col items-center gap-0.5"
              >
                <Icon
                  className={cn(
                    'h-[18px] w-[18px] transition-colors duration-200',
                    active || lifted ? 'text-white' : 'text-white/58',
                  )}
                  strokeWidth={active || lifted ? 2.2 : 1.75}
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    'text-[10px] font-medium leading-none tracking-[0.01em] normal-case transition-colors duration-200',
                    active || lifted ? 'text-white' : 'text-white/55',
                  )}
                >
                  {item.label}
                </span>
              </motion.span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
