'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ULTRA CONFIGURATOR — "Start Your Project." (#configurator — task ULTRA-1)
 * ─────────────────────────────────────────────────────────────────────────────
 * The doorway to the GENUINE seven-step project configurator (the real drawer
 * mounted by the site layout — real validation, real submission to
 * POST /api/enquiries, real ENQ-… reference). This section only opens it.
 *
 *  · A hairline 7-cell grid previews the drawer's real stages.
 *  · The primary CTA is a hard white square; the secondary link jumps to the
 *    real contact form below.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ArrowDown } from 'lucide-react'
import { useConfigurator } from '@/components/site/configurator/configurator-store'
import { scrollToId } from '@/lib/site/motion'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

/** The drawer's real steps, mirrored as a preview (single source: drawer). */
const STEPS = [
  'Service',
  'Goal',
  'Scope',
  'Budget & timing',
  'Project info',
  'Contact',
  'Review',
] as const

export function UltraConfigurator() {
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
    <section id="configurator" aria-label="Project configurator" className="relative scroll-mt-24">
      <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <motion.p {...reveal(0)} className="mono-label flex items-center gap-3 text-white/50">
          <span aria-hidden="true" className="mono-hairline h-px w-12" />
          05 — Configurator
        </motion.p>

        <motion.h2
          {...reveal(0.08)}
          className="mt-5 text-[clamp(2.8rem,7vw,6.5rem)] leading-[0.95]"
        >
          START YOUR <span className="ultra-stroke-w">PROJECT.</span>
        </motion.h2>

        <motion.p
          {...reveal(0.14)}
          className="mt-7 max-w-2xl text-pretty text-base leading-[1.75] text-white/60 sm:text-lg"
        >
          A guided seven-step brief — the service you need, the goal, the scope, the
          budget and timing — submitted straight to the studio. Two minutes, no
          account, and a real enquiry reference you can quote in any follow-up.
        </motion.p>

        {/* ── the drawer's real stages as a hairline grid ────────────────── */}
        <motion.ol
          {...reveal(0.2)}
          className="mt-12 grid grid-cols-2 gap-px border border-white/15 bg-white/15 sm:grid-cols-4 lg:grid-cols-7"
        >
          {STEPS.map((step, i) => (
            <li key={step} className="bg-black p-4">
              <p className="mono-label text-white/40">{String(i + 1).padStart(2, '0')}</p>
              <p className="font-dharma mt-2 text-[0.95rem] leading-tight text-white/85">
                {step.toUpperCase()}
              </p>
            </li>
          ))}
        </motion.ol>

        <motion.div {...reveal(0.26)} className="mt-12 flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:gap-8">
          <button
            type="button"
            onClick={() => openConfigurator()}
            data-testid="configurator-open"
            className="group inline-flex min-h-14 items-center gap-3 border border-white bg-white px-9 text-[0.85rem] font-semibold uppercase tracking-[0.18em] text-black transition-colors duration-300 hover:bg-black hover:text-white"
          >
            Open the configurator
            <ArrowRight
              className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => scrollToId('contact')}
            className="mono-label group inline-flex min-h-14 items-center gap-2.5 text-white/60 transition-colors duration-300 hover:text-white"
          >
            Prefer a direct message?
            <ArrowDown
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-y-0.5"
              aria-hidden="true"
            />
          </button>
        </motion.div>
      </div>
    </section>
  )
}
