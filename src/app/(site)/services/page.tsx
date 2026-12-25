import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react'
import { site } from '@/lib/site-content'
import { loadPricingCatalog } from '@/lib/public-pricing-server'
import { ServicesOverviewPricing } from '@/components/site/pricing/pricing-ui'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Services',
  description: 'Website & digital services, video production & creative services, and video editing & post-production — delivered by one accountable studio.',
  alternates: { canonical: '/services' },
}

/**
 * SERVICES — monochrome overview of the real ASTA divisions (task
 * MONO-2). Every service, deliverable and link is real content from
 * site.divisions; each division carries its grayscale photograph, its
 * dedicated page link and a deep-link into the home configurator.
 */
export default async function ServicesPage() {
  const catalog = await loadPricingCatalog(false)
  return (
    <div className="site-mono relative bg-black text-white">
      {/* masthead */}
      <section className="relative overflow-hidden border-b border-white/10 pt-28" aria-labelledby="services-page-heading">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-0 h-72 w-72 rounded-full bg-white/[0.05] blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Services
          </p>
          <h1 id="services-page-heading" className="mt-6 max-w-3xl text-balance text-[clamp(2.4rem,5.5vw,4.5rem)] font-light leading-[1.06] tracking-[-0.03em]">
            Everything your brand needs online — built and filmed by{' '}
            <span className="font-serif-display font-normal italic">one team.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-pretty text-base leading-relaxed text-white/60 sm:text-lg">
            We keep three service lines under one roof — website design & build,
            video production, and video editing & post-production — so your
            site, your footage and your finished films are planned together,
            produced professionally and delivered on schedule.
          </p>
        </div>
      </section>

      {site.divisions.map((d, idx) => (
        <section
          key={d.slug}
          className={idx % 2 === 1 ? 'border-y border-white/10 bg-white/[0.015]' : ''}
          aria-labelledby={`svc-${d.slug}-heading`}
        >
          <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
            <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
              {/* division intro + photograph */}
              <div>
                <p className="mono-label flex items-center gap-3 text-white/55">
                  <span aria-hidden="true" className="mono-hairline h-px w-12" />
                  {`Division 0${idx + 1}`}
                </p>
                <div className="relative mt-8 aspect-[16/10] w-full overflow-hidden border border-white/10">
                  <Image
                    src={d.image}
                    alt={`${d.name} — ASTA AGENCY`}
                    fill
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="mono-img object-cover"
                  />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent" />
                  <span aria-hidden="true" className="mono-label absolute bottom-4 left-4 text-[0.6rem] text-white/80">
                    <d.icon className="mr-2 inline h-3.5 w-3.5" />
                    {d.shortName}
                  </span>
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <Link
                    href={d.href}
                    data-testid={`services-page-${d.slug}-link`}
                    className="group inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-6 text-[0.75rem] font-semibold uppercase tracking-[0.16em] text-black transition-colors duration-300 hover:bg-white/85"
                  >
                    Explore {d.shortName}
                    <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/#configurator`}
                    className="mono-label inline-flex min-h-11 items-center gap-1.5 text-white/55 transition-colors duration-300 hover:text-white"
                  >
                    Start a brief
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {/* division services */}
              <div>
                <h2 id={`svc-${d.slug}-heading`} className="text-[clamp(1.8rem,3.2vw,2.6rem)] font-light leading-[1.14] tracking-[-0.02em]">
                  {d.name}
                </h2>
                <p className="mt-4 text-pretty leading-[1.8] text-white/60">{d.intro}</p>

                <ul className="mt-8 border-t border-white/10">
                  {d.services.map(s => (
                    <li
                      key={s.title}
                      className="group/row border-b border-white/10 py-4 transition-colors duration-300 hover:bg-white/[0.03]"
                    >
                      <div className="flex items-start gap-4 px-1">
                        <s.icon className="mono-icon mt-0.5 h-[1.05rem] w-[1.05rem] shrink-0" strokeWidth={1.4} aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-[0.88rem] font-medium leading-snug text-white/90 transition-colors duration-300 group-hover/row:text-white">
                            {s.title}
                          </p>
                          <p className="mt-1 text-[0.8rem] leading-relaxed text-white/45">{s.body}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-2">
                  {d.deliverables.slice(0, 3).map(dl => (
                    <li key={dl} className="flex items-center gap-2 text-sm text-white/55">
                      <Check className="h-4 w-4 shrink-0 text-white/80" aria-hidden="true" />
                      {dl}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      ))}

      <ServicesOverviewPricing catalog={catalog} />

      {/* closing CTA */}
      <section className="border-t border-white/10" aria-labelledby="svc-cta-heading">
        <div className="mx-auto max-w-7xl px-5 py-16 text-center sm:px-8 lg:px-12 lg:py-24">
          <p className="mono-label flex items-center justify-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Next step
          </p>
          <h2 id="svc-cta-heading" className="mx-auto mt-6 max-w-2xl text-balance text-[clamp(1.8rem,3.6vw,3rem)] font-light leading-[1.14] tracking-[-0.02em]">
            Not sure which service{' '}
            <span className="font-serif-display font-normal italic">you need?</span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-pretty leading-[1.8] text-white/60">
            Describe your project in plain words — we&apos;ll recommend the right
            approach and a realistic budget band.
          </p>
          <div className="mt-9 flex justify-center">
            <Link
              href="/contact"
              className="group inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[0.78rem] font-semibold uppercase tracking-[0.16em] text-black transition-colors duration-300 hover:bg-white/85"
            >
              Discuss your project
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
