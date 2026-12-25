'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ULTRA SERVICES — "What We Do." (#services + #packages — task ULTRA-1)
 * ─────────────────────────────────────────────────────────────────────────────
 * The page's first WHITE plate — an inverted canvas for contrast rhythm.
 *
 *  · Division rows — each real division (site.divisions) is a full-width
 *    hairline row with a giant OUTLINED numeral; hovering flips the whole row
 *    to a black plate (.ultra-invert) while every child colour tracks it.
 *    Every real service title is listed as spaced mono items inside the row.
 *    The CTA opens the GENUINE project configurator drawer.
 *  · Packages block (#packages, deep-linked from /services and the footer) —
 *    the real packages as a black-on-white price table with the exact price
 *    strings; only the verified price renders bold, "Custom quote" stays dim.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { site } from '@/lib/site-content'
import { useConfigurator } from '@/components/site/configurator/configurator-store'
import { cn } from '@/lib/utils'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

const PACKAGE_COLUMNS = [
  { label: 'Web', packs: site.packages.web },
  { label: 'Video', packs: site.packages.video },
  { label: 'Editing', packs: site.packages.editing },
] as const

export function UltraServices() {
  const reduced = useReducedMotion()
  const openConfigurator = useConfigurator(s => s.openConfigurator)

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
      id="services"
      aria-label="Services"
      className="ultra-light relative scroll-mt-24 bg-white text-black"
    >
      <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <motion.header {...reveal(0)} className="max-w-3xl">
          <p className="mono-label flex items-center gap-3 text-black/55">
            <span aria-hidden="true" className="block h-px w-12 bg-black/40" />
            02 — Services
          </p>
          <h2 className="mt-5 text-[clamp(2.8rem,7vw,6.5rem)] leading-[0.95]">
            WHAT WE DO<span className="text-black/30">.</span>
          </h2>
          <p className="mt-5 max-w-2xl text-pretty text-sm leading-relaxed text-black/60 sm:text-base">
            Websites, applications and e-commerce from the web division; brand films,
            food content and social reels from the video division; editing, colour
            and sound from the post-production division — one team, one platform,
            one point of contact.
          </p>
        </motion.header>

        {/* ── division rows — hover flips each row to a black plate ─────── */}
        <div className="mt-14 border-b-2 border-black">
          {site.divisions.map((division, i) => (
            <motion.article
              key={division.slug}
              {...reveal(i * 0.06)}
              className="ultra-invert group border-t-2 border-black bg-white transition-colors duration-500 hover:bg-black"
            >
              <div className="grid gap-6 py-10 lg:grid-cols-[7rem_minmax(0,1fr)] lg:gap-12 lg:py-14">
                <span
                  aria-hidden="true"
                  className="ultra-stroke-b font-dharma text-[clamp(3rem,6vw,5.5rem)] leading-none"
                >
                  {`0${i + 1}`}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
                    <h3 className="text-[clamp(1.8rem,3.4vw,3rem)] leading-[1.05] text-black transition-colors duration-500 group-hover:text-white">
                      {division.name}
                    </h3>
                    <Link
                      href={division.href}
                      aria-label={`${division.name} — view division`}
                      className="mono-label inline-flex min-h-11 items-center gap-1.5 text-black/55 transition-colors duration-500 group-hover:text-white/70"
                    >
                      View division
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                  <p className="mt-3 max-w-xl text-pretty text-sm leading-relaxed text-black/60 transition-colors duration-500 group-hover:text-white/60 sm:text-[0.95rem]">
                    {division.tagline}
                  </p>
                  <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
                    {division.services.map(s => (
                      <li
                        key={s.title}
                        className="mono-label text-black/50 transition-colors duration-500 group-hover:text-white/50"
                      >
                        {s.title}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => openConfigurator()}
                    data-testid={`services-cta-${division.slug}`}
                    className="mt-9 inline-flex min-h-12 items-center gap-2.5 border border-black bg-black px-7 text-[0.75rem] font-semibold uppercase tracking-[0.16em] text-white transition-colors duration-300 group-hover:border-white group-hover:bg-white group-hover:text-black"
                  >
                    {division.cta}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.article>
          ))}
        </div>

        {/* ── packages & pricing (#packages — deep-linked) ──────────────── */}
        <div id="packages" className="mt-20 scroll-mt-28 lg:mt-24">
          <motion.header
            {...reveal(0)}
            className="flex flex-wrap items-end justify-between gap-6 border-t-2 border-black pt-10"
          >
            <h3 className="text-[clamp(1.9rem,4vw,3.4rem)] leading-none">
              PACKAGES &amp; PRICING<span className="text-black/30">.</span>
            </h3>
            <p className="max-w-xl text-pretty text-xs leading-relaxed text-black/50 sm:text-sm">
              {site.packages.intro}
            </p>
          </motion.header>

          <div className="mt-10 grid gap-10 lg:grid-cols-3 lg:gap-x-12">
            {PACKAGE_COLUMNS.map((column, ci) => (
              <motion.div key={column.label} {...reveal(ci * 0.08)}>
                <p className="mono-label flex items-center justify-between text-black/55">
                  <span>{column.label.toUpperCase()}</span>
                  <span className="text-black/35">{`PKG.0${ci + 1}`}</span>
                </p>
                <ul className="mt-4 border-t-2 border-black">
                  {column.packs.map(pack => (
                    <li
                      key={pack.name}
                      className="flex items-start justify-between gap-x-8 gap-y-2 border-b border-black/15 py-5"
                    >
                      <div className="min-w-0">
                        <p className="text-[0.9rem] font-semibold leading-snug">{pack.name}</p>
                        <p className="mt-1 text-[0.75rem] leading-relaxed text-black/50">
                          {pack.forWhom}
                        </p>
                      </div>
                      <p
                        className={cn(
                          'shrink-0 whitespace-nowrap pt-0.5 font-mono text-[0.78rem]',
                          pack.price === 'Custom quote' ? 'text-black/45' : 'font-bold'
                        )}
                      >
                        {pack.price}
                      </p>
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>

          <p className="mt-8 text-[0.7rem] leading-relaxed text-black/45">{site.packages.note}</p>
        </div>
      </div>
    </section>
  )
}
