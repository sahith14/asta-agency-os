import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { site } from '@/lib/site-content'
import { loadPricingCatalog } from '@/lib/public-pricing-server'
import { ServicesOverviewPricing } from '@/components/site/pricing/pricing-ui'
import { ServicesStartBriefButton } from '@/components/site/services-brief-button'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Services',
  description: 'Website & digital services, video production & creative services, and video editing & post-production — delivered by one accountable studio.',
  alternates: { canonical: '/services' },
}

/**
 * SERVICES — premium monochrome dark redesign matching the approved visual
 * reference. Uses real division copy, existing grayscale photography,
 * dedicated division links, and the live Project Configurator drawer.
 */
export default async function ServicesPage() {
  const catalog = await loadPricingCatalog(false)

  return (
    <div className="site-mono relative min-h-screen overflow-x-clip bg-black text-white">
      {/* Subtle flowing monochrome top-right wave glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[440px] overflow-hidden opacity-60"
      >
        <svg className="h-full w-full" viewBox="0 0 1440 440" fill="none" preserveAspectRatio="none">
          <defs>
            <linearGradient id="asta-svc-wave" x1="40%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="rgba(255,255,255,0)" />
              <stop offset="48%" stopColor="rgba(255,255,255,0.12)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          </defs>
          <path d="M 640 0 C 860 120, 1060 20, 1440 160 L 1440 0 Z" fill="url(#asta-svc-wave)" opacity="0.45" />
          <path d="M 760 290 C 980 120, 1180 60, 1460 110" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" fill="none" />
          <path d="M 660 320 C 900 180, 1140 110, 1460 180" stroke="rgba(255,255,255,0.08)" strokeWidth="1" fill="none" />
        </svg>
      </div>

      {/* Introduction */}
      <section
        className="relative mx-auto max-w-[1380px] px-5 pb-10 pt-28 sm:px-8 lg:px-10 lg:pb-12 lg:pt-32"
        aria-labelledby="services-page-heading"
      >
        <p className="flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#A3A3A3]">
          <span aria-hidden="true" className="block h-px w-8 bg-white/35" />
          Services / What we do
        </p>

        <div className="mt-4 grid items-center gap-6 lg:grid-cols-[1.25fr_0.75fr] lg:gap-10">
          <h1
            id="services-page-heading"
            className="font-dharma text-[clamp(2.8rem,5.4vw,4.9rem)] font-bold uppercase leading-[0.94] tracking-[0.01em] text-white"
          >
            Creative, Production &amp; Digital.
          </h1>
          <p className="text-pretty text-[0.94rem] leading-[1.68] text-[#A3A3A3] lg:border-l lg:border-white/15 lg:pl-9 sm:text-[1rem]">
            A full-service creative and digital agency — from websites and brand
            films to content production and post-production, we help businesses
            tell their story and grow online.
          </p>
        </div>
      </section>

      {/* Division Panels */}
      <div className="relative mx-auto max-w-[1380px] space-y-6 px-5 pb-16 sm:px-8 lg:px-10 lg:pb-24">
        {site.divisions.map((d, idx) => {
          const isOddCount = d.services.length % 2 === 1
          return (
            <section
              key={d.slug}
              aria-labelledby={`svc-${d.slug}-heading`}
              className="group/panel rounded-[20px] border border-white/[0.14] bg-[#090909]/95 p-5 transition-colors duration-300 hover:border-white/[0.24] sm:p-7 lg:p-8"
            >
              <div className="grid items-start gap-8 lg:grid-cols-[0.86fr_1.34fr] lg:gap-10">
                {/* Left Column — Division label, grayscale photo, CTAs */}
                <div className="flex flex-col">
                  <p className="flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-[#A3A3A3]">
                    <span aria-hidden="true" className="block h-px w-6 bg-white/35" />
                    {`Division 0${idx + 1}`}
                  </p>

                  <div className="relative mt-5 aspect-[16/10] w-full overflow-hidden rounded-[12px] border border-white/10 bg-[#111111]">
                    <Image
                      src={d.image}
                      alt={`${d.name} — ASTA AGENCY`}
                      fill
                      sizes="(max-width: 1024px) 100vw, 38vw"
                      className="object-cover grayscale contrast-[1.06] transition-transform duration-500 ease-out group-hover/panel:scale-[1.025]"
                    />
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-5">
                    <Link
                      href={d.href}
                      data-testid={`services-page-${d.slug}-link`}
                      className="group/btn inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-black transition-colors duration-200 hover:bg-[#e5e5e5]"
                    >
                      Explore Division
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                    <ServicesStartBriefButton />
                  </div>
                </div>

                {/* Right Column — Heading + 2-column service grid */}
                <div className="min-w-0">
                  <h2
                    id={`svc-${d.slug}-heading`}
                    className="font-dharma text-[clamp(2rem,3.4vw,3.1rem)] font-bold uppercase leading-[0.98] tracking-[0.015em] text-white"
                  >
                    {d.name}
                  </h2>

                  <ul className="mt-5 grid grid-cols-1 border-t border-white/[0.1] sm:grid-cols-2 sm:gap-x-8">
                    {d.services.map((s, sIdx) => {
                      const spanFull = isOddCount && sIdx === d.services.length - 1
                      return (
                        <li
                          key={s.title}
                          className={`group/row flex items-start gap-3.5 border-b border-white/[0.08] py-4 transition-colors duration-200 hover:border-white/[0.18] ${
                            spanFull ? 'sm:col-span-2' : ''
                          }`}
                        >
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-white/85 transition-colors duration-200 group-hover/row:border-white/20 group-hover/row:text-white">
                            <s.icon className="h-[1.05rem] w-[1.05rem]" strokeWidth={1.6} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[0.88rem] font-semibold leading-snug text-white">
                              {s.title}
                            </p>
                            <p className="mt-1 text-[0.79rem] leading-[1.55] text-[#8f8f8f]">
                              {s.body}
                            </p>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            </section>
          )
        })}
      </div>

      {/* Existing Starting-From Pricing Overview */}
      <ServicesOverviewPricing catalog={catalog} />

      {/* Closing CTA */}
      <section className="border-t border-white/10" aria-labelledby="svc-cta-heading">
        <div className="mx-auto max-w-7xl px-5 py-16 text-center sm:px-8 lg:px-12 lg:py-24">
          <p className="flex items-center justify-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#A3A3A3]">
            <span aria-hidden="true" className="block h-px w-8 bg-white/35" />
            Next step
          </p>
          <h2
            id="svc-cta-heading"
            className="mx-auto mt-5 max-w-2xl font-dharma text-[clamp(2.2rem,4vw,3.6rem)] font-bold uppercase leading-[0.98] tracking-[0.01em] text-white"
          >
            Not sure which service you need?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-[0.95rem] leading-[1.7] text-[#A3A3A3]">
            Describe your project in plain words — we&apos;ll recommend the right
            approach and a realistic budget band.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/contact"
              className="group inline-flex h-11 items-center gap-2.5 rounded-full bg-white px-7 text-[0.74rem] font-semibold uppercase tracking-[0.15em] text-black transition-colors duration-200 hover:bg-[#e5e5e5]"
            >
              Discuss your project
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
