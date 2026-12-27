'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ULTRA HERO — cinematic obsidian monochrome eclipse & peak opening
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, ArrowDown } from 'lucide-react'
import { scrollToId } from '@/lib/site/motion'
import { useConfigurator } from '@/components/site/configurator/configurator-store'
import { isFestiveActive } from '@/lib/seasonal'
import { FestiveHomeOverlay } from './festive-home-overlay'
import { UltraMarquee } from './marquee'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

const WORDS = [
  { text: 'DESIGN', outline: false },
  { text: 'BUILD.', outline: true },
  { text: 'GROW.', outline: false },
] as const

/** Rotating circular badge — opens the project configurator on click. */
function RotatingBadge({ onClick, festive }: { onClick: () => void; festive?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="hero-badge-cta"
      aria-label="Work with us — open the project configurator"
      className={`group absolute z-20 hidden h-28 w-28 items-center justify-center md:flex lg:h-32 lg:w-32 ${
        festive
          ? 'bottom-20 right-[29%] lg:bottom-24 lg:right-[30%]'
          : 'bottom-16 right-5 lg:bottom-20 lg:right-10'
      }`}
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
        <text
          fill="rgba(255,255,255,0.92)"
          className="font-dharma text-[14px] font-bold tracking-[0.22em]"
        >
          <textPath href="#ultra-badge-ring" textLength="288" lengthAdjust="spacingAndGlyphs">
            WORK WITH US · WORK WITH US · WORK WITH US ·
          </textPath>
        </text>
      </svg>
      <ArrowRight
        className="h-4 w-4 text-white transition-transform duration-300 group-hover:translate-x-1"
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
      className={`pointer-events-none absolute select-none font-dharma text-base leading-none text-white/45 ${className}`}
    >
      +
    </span>
  )
}

export function UltraHero() {
  const openConfigurator = useConfigurator(s => s.openConfigurator)
  const reduced = useReducedMotion()
  const [loaded, setLoaded] = useState(false)
  const [festive, setFestive] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const t = requestAnimationFrame(() => setLoaded(true))
    return () => cancelAnimationFrame(t)
  }, [])

  // Runtime seasonal window check (auto-expires Jan 3, 2027 00:00 IST)
  useEffect(() => {
    const sync = () => setFestive(isFestiveActive())
    const raf = requestAnimationFrame(sync)
    const timer = window.setInterval(sync, 30_000)
    return () => {
      cancelAnimationFrame(raf)
      window.clearInterval(timer)
    }
  }, [])

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  })
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '10%'])
  const ghostY = useTransform(scrollYProgress, [0, 1], ['0%', '20%'])

  const show = (delay: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 20 },
          animate: loaded ? { opacity: 1, y: 0 } : {},
          transition: { duration: 0.85, delay, ease: EASE },
        }

  const line = (delay: number) =>
    reduced
      ? { initial: false, animate: { y: '0%' } }
      : {
          initial: { y: '112%' },
          animate: loaded ? { y: '0%' } : { y: '112%' },
          transition: { duration: 1.0, delay, ease: EASE },
        }

  return (
    <section
      ref={sectionRef}
      aria-label="ASTA AGENCY — design, build, grow"
      className="relative flex min-h-[100svh] flex-col overflow-hidden bg-black text-white"
    >
      {/* ── cinematic eclipse, peak & luminous monochrome waves ──────────── */}
      <motion.div
        aria-hidden="true"
        style={reduced ? undefined : { y: bgY }}
        className="pointer-events-none absolute inset-0 z-0"
      >
        <img
          src={festive ? '/images/site/hero-festive.jpg' : '/images/site/hero-eclipse.jpg'}
          alt=""
          className="h-full w-full object-cover object-[72%_48%] opacity-95 transition-opacity duration-700"
        />
        {/* Seamless obsidian scrims — keep left copy pure black & melt edges */}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#000000_0%,rgba(0,0,0,0.92)_28%,rgba(0,0,0,0.52)_48%,rgba(0,0,0,0.08)_72%,rgba(0,0,0,0.22)_100%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.72)_0%,rgba(0,0,0,0.08)_22%,rgba(0,0,0,0)_70%,rgba(0,0,0,0.78)_100%)]" />
      </motion.div>

      {/* ── temporary animated Christmas & New Year layer (homepage only) ── */}
      {festive && <FestiveHomeOverlay />}

      {/* ── ghost word — faint ASTA emerging behind the eclipse peak ─────── */}
      <motion.span
        aria-hidden="true"
        style={reduced ? undefined : { y: ghostY }}
        className="pointer-events-none absolute -right-[2%] top-[19%] z-[1] hidden select-none font-dharma text-[32vw] font-black leading-none tracking-[0.02em] text-white/[0.045] lg:block"
      >
        ASTA
      </motion.span>

      {/* ── registration marks + vertical rail ───────────────────────────── */}
      <Crosshair className="left-5 top-20 z-10 sm:left-8 lg:left-10" />
      <Crosshair className="right-5 top-20 z-10 sm:right-8 lg:right-10" />
      <p
        aria-hidden="true"
        className="mono-label absolute left-5 top-[58%] z-10 hidden -translate-y-1/2 rotate-180 select-none whitespace-nowrap text-[0.62rem] tracking-[0.26em] text-white/45 [writing-mode:vertical-rl] xl:block"
      >
        ASTA AGENCY — DESIGN · BUILD · GROW
      </p>

      {/* ── left-aligned hero typography ─────────────────────────────────── */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-5 pb-12 pt-24 sm:px-8 lg:px-16 lg:pb-14 lg:pt-28">
        <motion.p
          {...show(0.05)}
          className="mono-label flex items-center gap-3 text-[0.65rem] tracking-[0.22em] text-white/75"
        >
          <span aria-hidden="true" className="block h-px w-5 bg-white/40" />
          <span>ASTA AGENCY — CREATIVE &amp; TECHNOLOGY STUDIO</span>
        </motion.p>

        <h1 data-testid="hero-heading" className="mt-6">
          {WORDS.map((w, i) => (
            <span key={w.text} className="block overflow-hidden pb-[0.03em] -mb-[0.02em]">
              <motion.span
                {...line(0.16 + i * 0.12)}
                className={`block font-dharma text-[clamp(4.4rem,13vw,11.6rem)] font-black leading-[0.87] tracking-[0.01em] ${
                  w.outline ? 'ultra-stroke-w' : 'text-[#f4f4f4]'
                }`}
              >
                {w.text}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          {...show(0.65)}
          className="mt-7 max-w-[430px] text-pretty text-[0.95rem] leading-[1.68] text-white/75 sm:text-[1.04rem]"
        >
          A creative and technology agency that helps brands build a powerful presence,
          create meaningful experiences, and grow with clarity and purpose.
        </motion.p>

        <motion.div
          {...show(0.8)}
          className="mt-7 flex flex-wrap items-center gap-4"
        >
          <button
            type="button"
            onClick={() => openConfigurator()}
            data-testid="hero-start-project"
            className="group inline-flex min-h-10 items-center gap-2.5 border border-white/85 bg-white px-5 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-black transition-colors duration-300 hover:bg-transparent hover:text-white"
          >
            Work with us
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => scrollToId('work')}
            data-testid="hero-see-work"
            className="inline-flex min-h-10 items-center gap-2 border border-white/25 bg-black/30 px-5 text-[0.7rem] uppercase tracking-[0.18em] text-white/80 backdrop-blur-sm transition-colors duration-300 hover:border-white hover:text-white"
          >
            Our work
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </motion.div>
      </div>

      <RotatingBadge onClick={() => openConfigurator()} festive={festive} />

      {/* ── bottom ticker — closes the hero; Selected Work starts right after */}
      <UltraMarquee />
    </section>
  )
}
