'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ULTRA HERO — editorial monochrome brutalism (task ULTRA-1)
 * ─────────────────────────────────────────────────────────────────────────────
 * A viewport-filling black opening built from typography alone:
 *
 *  · STAIRCASE HEADLINE — "DESIGN / BUILD. / GROW." in Dharma Heavy at up to
 *    ~12.5rem, each line masked-revealed and indented a step further right;
 *    the middle word is OUTLINED (.ultra-stroke-w) for the paper-cut contrast.
 *  · ROTATING BADGE — a circular "WORK WITH US" text ring that slowly spins
 *    (.ultra-spin) and opens the REAL project configurator on click.
 *  · GHOST WORD — a giant gradient-filled "ASTA" drifting on scroll
 *    parallax (.ultra-gradient-w — top-lit white sheen, clearly visible).
 *  · VERTICAL RAIL — rotated studio line down the left edge (xl only).
 *  · CROSSHAIRS — "+" registration marks in the upper corners.
 *  · META BAR — mono row: what we do / where we work / an animated scroll cue.
 *  · WHITE TICKER — <UltraMarquee /> closes the hero as its bottom edge, so
 *    Selected Work still begins IMMEDIATELY after (order rule preserved).
 *
 * Everything animates transform/opacity only; reduced motion collapses the
 * reveals to static states and the loops are killed in CSS.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, ArrowDown } from 'lucide-react'
import { scrollToId } from '@/lib/site/motion'
import { useConfigurator } from '@/components/site/configurator/configurator-store'
import { UltraMarquee } from './marquee'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

/** Staircase — each line steps one 0.9em further right on large screens. */
const WORDS = [
  { text: 'DESIGN', outline: false, indent: '' },
  { text: 'BUILD.', outline: true, indent: 'lg:pl-[0.85em]' },
  { text: 'GROW.', outline: false, indent: 'lg:pl-[1.7em]' },
] as const

/** Rotating circular badge — the hero's sculptural CTA (opens the drawer). */
function RotatingBadge({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="hero-badge-cta"
      aria-label="Work with us — open the project configurator"
      className="group absolute bottom-32 right-6 z-20 hidden h-32 w-32 items-center justify-center md:flex lg:bottom-36 lg:right-12"
    >
      <svg
        viewBox="0 0 120 120"
        className="ultra-spin absolute inset-0 h-full w-full"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <path
            id="ultra-badge-ring"
            d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0"
            fill="none"
          />
        </defs>
        <text fill="rgba(255,255,255,0.85)">
          <textPath href="#ultra-badge-ring" textLength="288" lengthAdjust="spacingAndGlyphs">
            WORK WITH US · DESIGN BUILD GROW · WORK WITH US ·
          </textPath>
        </text>
      </svg>
      <ArrowRight
        className="h-5 w-5 text-white transition-transform duration-300 group-hover:translate-x-1.5"
        aria-hidden="true"
      />
    </button>
  )
}

/** Registration-mark "+" for the corners. */
function Crosshair({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute select-none font-dharma text-sm leading-none text-white/40 ${className}`}
    >
      +
    </span>
  )
}

export function UltraHero() {
  const openConfigurator = useConfigurator(s => s.openConfigurator)
  const reduced = useReducedMotion()
  const [loaded, setLoaded] = useState(false)
  const mounted = useRef(false)
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (mounted.current) return
    mounted.current = true
    const t = requestAnimationFrame(() => setLoaded(true))
    return () => cancelAnimationFrame(t)
  }, [])

  /* Ghost word drifts away as the hero scrolls off (reduced-motion gated) */
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  })
  const ghostY = useTransform(scrollYProgress, [0, 1], ['0%', '22%'])

  const show = (delay: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 24 },
          animate: loaded ? { opacity: 1, y: 0 } : {},
          transition: { duration: 0.9, delay, ease: EASE },
        }

  const line = (delay: number) =>
    reduced
      ? { initial: false, animate: { y: '0%' } }
      : {
          initial: { y: '112%' },
          animate: loaded ? { y: '0%' } : { y: '112%' },
          transition: { duration: 1.05, delay, ease: EASE },
        }

  return (
    <section
      ref={sectionRef}
      aria-label="ASTA AGENCY — design, build, grow"
      className="relative flex min-h-[100svh] flex-col overflow-hidden bg-black text-white"
    >
      {/* ── ghost word — giant gradient ASTA drifting behind the type ─────── */}
      <motion.span
        aria-hidden="true"
        style={reduced ? undefined : { y: ghostY }}
        className="ultra-gradient-w pointer-events-none absolute -right-[5%] top-[14%] hidden select-none font-dharma text-[34vw] leading-none lg:block"
      >
        ASTA
      </motion.span>

      {/* ── registration marks + vertical rail ─────────────────────────────── */}
      <Crosshair className="left-5 top-24 sm:left-8 lg:left-12" />
      <Crosshair className="right-5 top-24 sm:right-8 lg:right-12" />
      <p
        aria-hidden="true"
        className="mono-label absolute left-6 top-1/2 hidden -translate-y-1/2 rotate-180 select-none whitespace-nowrap text-white/35 [writing-mode:vertical-rl] xl:block"
      >
        ASTA AGENCY — DESIGN · BUILD · GROW
      </p>

      {/* ── the type ───────────────────────────────────────────────────────── */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-5 pb-10 pt-28 sm:px-8 lg:px-12 lg:pt-32">
        <motion.p {...show(0.05)} className="mono-label flex items-center gap-3 text-white/70">
          <span aria-hidden="true" className="h-1.5 w-1.5 bg-white" />
          <span>ASTA AGENCY — CREATIVE &amp; TECHNOLOGY STUDIO</span>
        </motion.p>

        <h1 data-testid="hero-heading" className="mt-8">
          {WORDS.map((w, i) => (
            <span key={w.text} className={`block overflow-hidden pb-[0.06em] -mb-[0.02em] ${w.indent}`}>
              <motion.span
                {...line(0.18 + i * 0.13)}
                className={`block text-[clamp(3.6rem,15vw,12.5rem)] leading-[0.9] ${w.outline ? 'ultra-stroke-w' : ''}`}
              >
                {w.text}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          {...show(0.8)}
          className="mt-9 max-w-md text-pretty text-base leading-[1.75] text-white/60 sm:text-lg"
        >
          A creative and technology agency that helps brands build a powerful presence,
          create meaningful experiences, and grow with clarity and purpose.
        </motion.p>

        <motion.div
          {...show(0.94)}
          className="mt-10 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-x-5"
        >
          <button
            type="button"
            onClick={() => openConfigurator()}
            data-testid="hero-start-project"
            className="group inline-flex min-h-12 items-center gap-3 border border-white bg-white px-8 text-[0.8rem] font-semibold uppercase tracking-[0.18em] text-black transition-colors duration-300 hover:bg-black hover:text-white"
          >
            Work with us
            <ArrowRight
              className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => scrollToId('work')}
            data-testid="hero-see-work"
            className="inline-flex min-h-12 items-center gap-3 border border-white/30 px-8 text-[0.8rem] uppercase tracking-[0.18em] text-white/85 transition-colors duration-300 hover:border-white hover:text-white"
          >
            Our work
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </motion.div>
      </div>

      <RotatingBadge onClick={() => openConfigurator()} />

      {/* ── meta bar — the hero's dark footer row ──────────────────────────── */}
      <div className="relative z-10 border-t border-white/15">
        <div className="mono-label mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-2 px-5 py-5 text-white/50 sm:grid-cols-3 sm:items-center sm:px-8 sm:gap-6 lg:px-12">
          <p>WEBSITES · VIDEO · GROWTH</p>
          <p className="sm:text-center">UNITED KINGDOM — WORKING WORLDWIDE</p>
          <p className="flex items-center gap-3 sm:justify-end">
            SCROLL
            <span aria-hidden="true" className="ultra-cue block h-px w-10 bg-white/70" />
          </p>
        </div>
      </div>

      {/* ── the white ticker — hero's closing edge; Work begins right after ── */}
      <UltraMarquee />
    </section>
  )
}
