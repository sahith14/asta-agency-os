'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ULTRA ABOUT — "More Than An Agency." (#about — task ULTRA-1)
 * ─────────────────────────────────────────────────────────────────────────────
 * Back to black after the white services plate. The real story copy and
 * mission from site.about / site.intro — a pull-quote mission line, the
 * two-paragraph story, the four numbered why-us cells (outlined numerals)
 * and the approach line. No invented numbers anywhere.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { motion, useReducedMotion } from 'framer-motion'
import { site } from '@/lib/site-content'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

export function UltraAbout() {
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
    <section id="about" aria-label="About ASTA" className="relative scroll-mt-24">
      <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <motion.p {...reveal(0)} className="mono-label flex items-center gap-3 text-white/50">
          <span aria-hidden="true" className="mono-hairline h-px w-12" />
          03 — The studio
        </motion.p>

        <motion.h2
          {...reveal(0.08)}
          className="mt-5 text-[clamp(2.8rem,7vw,6.5rem)] leading-[0.95]"
        >
          MORE THAN <span className="ultra-stroke-w">AN AGENCY.</span>
        </motion.h2>

        <motion.blockquote
          {...reveal(0.14)}
          className="mt-12 max-w-3xl border-l-2 border-white pl-6 text-[clamp(1.15rem,2.2vw,1.8rem)] leading-[1.45] text-white/85 sm:pl-8"
        >
          {site.about.mission}
        </motion.blockquote>

        <div className="mt-12 grid max-w-5xl gap-8 lg:grid-cols-2 lg:gap-x-16">
          {site.about.story.map((paragraph, i) => (
            <motion.p
              key={i}
              {...reveal(0.18 + i * 0.06)}
              className="text-pretty text-sm leading-[1.8] text-white/55 sm:text-[0.95rem]"
            >
              {paragraph}
            </motion.p>
          ))}
        </div>

        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {site.intro.whyUs.map((v, i) => (
            <motion.div
              key={v.title}
              {...reveal(i * 0.06)}
              className="border border-white/15 p-6 transition-colors duration-500 hover:border-white/35"
            >
              <span aria-hidden="true" className="ultra-stroke-w font-dharma text-3xl leading-none sm:text-4xl">
                {`0${i + 1}`}
              </span>
              <h3 className="mt-4 text-lg leading-tight">{v.title}</h3>
              <p className="mt-2 text-[0.8rem] leading-relaxed text-white/50">{v.body}</p>
            </motion.div>
          ))}
        </div>

        <motion.p
          {...reveal(0.2)}
          className="mt-12 max-w-3xl border-t border-white/15 pt-8 text-pretty text-sm leading-[1.8] text-white/60 sm:text-base"
        >
          {site.about.approach}
        </motion.p>
      </div>
    </section>
  )
}
