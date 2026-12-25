'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ULTRA CONTACT — "Let's Talk." (#contact — task ULTRA-1)
 * ─────────────────────────────────────────────────────────────────────────────
 * Split closing section — left: the giant invitation, the real response
 * promise from site.contact.intro, the location line and the privacy note;
 * right: the EXISTING <EnquiryForm /> (real API, untouched) nested in its own
 * `.site-mono` scope so its semantic tokens resolve dark. A text link opens
 * the genuine project configurator.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Instagram, MapPin } from 'lucide-react'
import { EnquiryForm } from '@/components/site/enquiry-form'
import { useConfigurator } from '@/components/site/configurator/configurator-store'
import { site } from '@/lib/site-content'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

export function UltraContact() {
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
    <section id="contact" aria-label="Contact ASTA" className="relative scroll-mt-24">
      <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="grid gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:gap-x-20">
          <div>
            <motion.p {...reveal(0)} className="mono-label flex items-center gap-3 text-white/50">
              <span aria-hidden="true" className="mono-hairline h-px w-12" />
              06 — Contact
            </motion.p>

            <motion.h2
              {...reveal(0.08)}
              className="mt-5 text-[clamp(2.8rem,7vw,6.5rem)] leading-[0.95]"
            >
              LET&apos;S <span className="ultra-stroke-w">TALK.</span>
            </motion.h2>

            <motion.p
              {...reveal(0.14)}
              className="mt-7 max-w-md text-pretty text-sm leading-[1.8] text-white/60 sm:text-base"
            >
              {site.contact.intro}
            </motion.p>

            <motion.p {...reveal(0.18)} className="mono-label mt-8 flex items-start gap-3 text-white/55">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="normal-case tracking-[0.12em]">{site.company.location}</span>
            </motion.p>

            {/* the real Instagram profile — @astavisuals */}
            <motion.p {...reveal(0.2)} className="mono-label mt-5 flex items-start gap-3">
              <Instagram className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden="true" />
              <a
                href="https://www.instagram.com/astavisuals/"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="contact-instagram-link"
                className="normal-case tracking-[0.12em] text-white/55 transition-colors duration-300 hover:text-white"
              >
                @astavisuals on Instagram
              </a>
            </motion.p>

            <motion.p
              {...reveal(0.22)}
              className="mt-8 max-w-md border-t border-white/15 pt-5 text-[0.78rem] leading-relaxed text-white/40"
            >
              {site.contact.privacy}
            </motion.p>

            <motion.button
              {...reveal(0.26)}
              type="button"
              onClick={() => openConfigurator()}
              data-testid="contact-configurator-link"
              className="group mt-9 inline-flex min-h-11 items-center gap-2.5 text-[0.78rem] font-medium uppercase tracking-[0.16em] text-white/75 transition-colors duration-300 hover:text-white"
            >
              Prefer a guided brief? Start the project configurator
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1.5"
                aria-hidden="true"
              />
            </motion.button>
          </div>

          <motion.div {...reveal(0.12)}>
            <div className="site-mono">
              <EnquiryForm />
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
