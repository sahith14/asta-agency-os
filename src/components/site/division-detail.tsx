import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react'
import { publicFileExists } from '@/lib/site-media'
import { site, type SiteDivision } from '@/lib/site-content'
import type { PricingCategory } from '@/lib/public-pricing'
import { CategoryStartingPrices } from '@/components/site/pricing/pricing-ui'

/**
 * Shared detailed public page for one service division — monochrome system
 * (task MONO-2). All content comes from site.divisions (services,
 * deliverables, real package price strings, indicative-pricing note); the
 * enquiry CTA leads to /contact and the packages block deep-links to /#packages.
 */
export function DivisionDetail({
  division,
  pricingCategory,
  pricingDisclaimer,
}: {
  division: SiteDivision
  pricingCategory?: PricingCategory
  pricingDisclaimer?: string
}) {
  const packages =
    division.slug === 'web-development'
      ? site.packages.web
      : division.slug === 'video-editing'
        ? site.packages.editing
        : site.packages.video
  return (
    <div className="site-mono relative bg-black text-white">
      {/* Division hero */}
      <section className="relative overflow-hidden border-b border-white/10 pt-28" aria-labelledby="division-heading">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 top-0 h-72 w-72 rounded-full bg-white/[0.05] blur-3xl"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-14 sm:px-8 lg:grid-cols-2 lg:gap-20 lg:px-12 lg:py-20">
          <div>
            <p className="mono-label flex items-center gap-3 text-white/55">
              <span aria-hidden="true" className="mono-hairline h-px w-12" />
              Services
            </p>
            <h1 id="division-heading" className="mt-6 text-balance text-[clamp(2.2rem,5vw,4rem)] font-light leading-[1.08] tracking-[-0.03em]">
              {division.name}
            </h1>
            <p className="mt-6 text-lg font-light text-white/85">{division.tagline}</p>
            <p className="mt-4 text-pretty leading-[1.8] text-white/60">{division.intro}</p>
            <div className="mt-9 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Link
                href="/contact"
                className="group inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[0.78rem] font-semibold uppercase tracking-[0.16em] text-black transition-colors duration-300 hover:bg-white/85"
              >
                {division.cta}
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
              </Link>
              <Link
                href="/#packages"
                className="mono-label inline-flex min-h-11 items-center gap-1.5 text-white/55 transition-colors duration-300 hover:text-white"
              >
                See packages
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="relative aspect-[16/10] w-full overflow-hidden border border-white/10">
            {publicFileExists(division.image) ? (
              <Image
                src={division.image}
                alt={`${division.name} example visual`}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="mono-img object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white/[0.06] via-transparent to-white/[0.03]">
                <division.icon className="h-10 w-10 text-white/40" aria-hidden="true" />
              </div>
            )}
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent" />
          </div>
        </div>
      </section>

      {/* Services in this division */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20" aria-labelledby="division-services-heading">
        <p className="mono-label flex items-center gap-3 text-white/55">
          <span aria-hidden="true" className="mono-hairline h-px w-12" />
          What we offer
        </p>
        <h2 id="division-services-heading" className="mt-6 text-[clamp(1.8rem,3.4vw,2.8rem)] font-light leading-[1.14] tracking-[-0.02em]">
          Built by this{' '}
          <span className="font-serif-display font-normal italic">division.</span>
        </h2>
        <div className="mt-12 grid gap-px overflow-hidden border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {division.services.map((s, si) => (
            <article key={s.title} className="group bg-black p-6 transition-colors duration-500 hover:bg-[#0a0a0a] sm:p-7">
              <div className="flex items-center justify-between">
                <s.icon className="mono-icon h-[1.1rem] w-[1.1rem]" strokeWidth={1.4} aria-hidden="true" />
                <span className="mono-label text-white/35" aria-hidden="true">{String(si + 1).padStart(2, '0')}</span>
              </div>
              <h3 className="mt-6 text-[0.92rem] font-medium leading-snug text-white">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/50">{s.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Deliverables */}
      <section className="border-y border-white/10 bg-white/[0.015]" aria-labelledby="division-deliverables-heading">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
            <div>
              <p className="mono-label flex items-center gap-3 text-white/55">
                <span aria-hidden="true" className="mono-hairline h-px w-12" />
                Deliverables
              </p>
              <h2 id="division-deliverables-heading" className="mt-6 text-[clamp(1.8rem,3.4vw,2.8rem)] font-light leading-[1.14] tracking-[-0.02em]">
                {division.slug === 'web-development'
              ? 'What a website project delivers'
              : division.slug === 'video-editing'
                ? 'What an editing project delivers'
                : 'What a video project delivers'}
              </h2>
              <p className="mt-5 text-pretty leading-[1.8] text-white/60">
                Every proposal lists its deliverables explicitly, so you always
                know exactly what you are getting.
              </p>
            </div>
            <ul className="grid content-start gap-px overflow-hidden border border-white/10 bg-white/10 sm:grid-cols-2">
              {division.deliverables.map((d, di) => (
                <li key={d} className="flex items-start gap-2.5 bg-black p-4 text-sm text-white/75">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
                  <span>
                    <span className="mono-label mr-2 text-[0.55rem] text-white/40" aria-hidden="true">{String(di + 1).padStart(2, '0')}</span>
                    {d}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Starting-from pricing for this division (DB-backed) */}
      {pricingCategory && pricingDisclaimer ? (
        <CategoryStartingPrices category={pricingCategory} disclaimer={pricingDisclaimer} variant="light" />
      ) : (
        <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20" aria-labelledby="division-packages-heading">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Packages
          </p>
          <h2 id="division-packages-heading" className="mt-6 text-[clamp(1.8rem,3.4vw,2.8rem)] font-light leading-[1.14] tracking-[-0.02em]">
            Indicative packages
          </h2>
          <p className="mt-5 max-w-2xl text-pretty leading-[1.8] text-white/60">{site.packages.intro}</p>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {packages.map(p => (
              <div
                key={p.name}
                className="flex flex-col border border-white/10 p-6 transition-[border-color] duration-500 hover:border-white/30"
              >
                <h3 className="text-[0.95rem] font-medium text-white">{p.name}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-white/45">{p.forWhom}</p>
                <ul className="mt-5 flex-1 space-y-2 border-t border-white/10 pt-5">
                  {p.includes.map(i => (
                    <li key={i} className="flex items-start gap-2 text-sm text-white/65">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/60" aria-hidden="true" />
                      <span>{i}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-6 border-t border-white/10 pt-4">
                  <p className="font-mono text-[0.85rem] tracking-[0.02em] text-white">{p.price}</p>
                  <p className="mt-1 text-xs text-white/40">{p.recurring}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-8 text-xs leading-relaxed text-white/40">{site.packages.note}</p>
        </section>
      )}

      {/* CTA */}
      <section className="border-t border-white/10 bg-white/[0.015]" aria-labelledby="division-cta-heading">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-5 py-14 text-center sm:px-8 md:flex-row md:text-left lg:px-12">
          <h2 id="division-cta-heading" className="text-[clamp(1.6rem,3vw,2.4rem)] font-light leading-[1.15] tracking-[-0.02em]">
            Have a project in{' '}
            <span className="font-serif-display font-normal italic">mind?</span>
          </h2>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Link
              href="/contact"
              className="group inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[0.78rem] font-semibold uppercase tracking-[0.16em] text-black transition-colors duration-300 hover:bg-white/85"
            >
              {division.cta}
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
            </Link>
            <Link
              href="/portfolio"
              className="inline-flex min-h-12 items-center gap-2.5 rounded-full border border-white/25 px-7 text-[0.78rem] font-medium uppercase tracking-[0.16em] text-white/85 transition-colors duration-300 hover:border-white/60 hover:text-white"
            >
              See our work
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
