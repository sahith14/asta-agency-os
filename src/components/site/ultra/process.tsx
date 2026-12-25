'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ULTRA PROCESS — "How We Work." (#process — task ULTRA-1)
 * ─────────────────────────────────────────────────────────────────────────────
 * The second WHITE plate. All seven real steps from site.process as full-width
 * rows — giant OUTLINED numerals (01–07), the step title and body, and the
 * web/video variants as spaced mono lines. Hovering flips a row to a black
 * plate (.ultra-invert), mirroring the services section.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { motion, useReducedMotion } from 'framer-motion'
import { site } from '@/lib/site-content'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

export function UltraProcess() {
  const reduced = useReducedMotion()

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
    <section
      id="process"
      aria-label="Our approach"
      className="ultra-light relative scroll-mt-24 bg-white text-black"
    >
      <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <motion.header {...reveal(0)} className="max-w-3xl">
          <p className="mono-label flex items-center gap-3 text-black/55">
            <span aria-hidden="true" className="block h-px w-12 bg-black/40" />
            04 — Approach
          </p>
          <h2 className="mt-5 text-[clamp(2.8rem,7vw,6.5rem)] leading-[0.95]">
            HOW WE WORK<span className="text-black/30">.</span>
          </h2>
          <p className="mt-5 max-w-2xl text-pretty text-sm leading-relaxed text-black/60 sm:text-base">
            {site.process.intro}
          </p>
        </motion.header>

        <div className="mt-14 border-b-2 border-black">
          {site.process.steps.map((step, i) => (
            <motion.div
              key={step.n}
              {...reveal(i * 0.04)}
              className="ultra-invert group grid gap-4 border-t-2 border-black bg-white py-8 transition-colors duration-500 hover:bg-black sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-8 lg:py-10"
            >
              <span
                aria-hidden="true"
                className="ultra-stroke-b font-dharma text-[clamp(2.4rem,5vw,4.6rem)] leading-none"
              >
                {String(step.n).padStart(2, '0')}
              </span>
              <div>
                <h3 className="text-xl leading-[1.1] text-black transition-colors duration-500 group-hover:text-white sm:text-2xl">
                  {step.title}
                </h3>
                <p className="mt-3 max-w-2xl text-pretty text-[0.9rem] leading-relaxed text-black/60 transition-colors duration-500 group-hover:text-white/60">
                  {step.body}
                </p>
                <p className="mono-label mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-black/45 transition-colors duration-500 group-hover:text-white/45">
                  <span>WEB — {step.web}</span>
                  <span>VIDEO — {step.video}</span>
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
