import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { publicFileExists } from '@/lib/site-media'
import { site } from '@/lib/site-content'

export const metadata: Metadata = {
  title: 'About Us',
  description: 'ASTA AGENCY is a creative studio with three service lines — websites, video production and video editing — delivered by one accountable team, built around long-term client relationships.',
  alternates: { canonical: '/about' },
}

/**
 * ABOUT — monochrome editorial page (task MONO-2). Same real content as
 * before (story, mission, values, approach, why-us) restyled into the black
 * canvas system: mono eyebrows, light display type, hairline grids, the
 * studio photograph in grayscale. No invented history, numbers or awards.
 */
export default function AboutPage() {
  return (
    <div className="site-mono relative bg-black text-white">
      {/* masthead */}
      <section className="relative overflow-hidden border-b border-white/10 pt-28" aria-labelledby="about-heading">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 top-0 h-72 w-72 rounded-full bg-white/[0.05] blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            About us
          </p>
          <h1 id="about-heading" className="mt-6 max-w-3xl text-balance text-[clamp(2.4rem,5.5vw,4.5rem)] font-light leading-[1.06] tracking-[-0.03em]">
            The studio behind your website{' '}
            <span className="font-serif-display font-normal italic">and your film.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-pretty text-base leading-relaxed text-white/60 sm:text-lg">
            {site.company.foundedLine}
          </p>
        </div>
      </section>

      {/* story — text column beside a framed grayscale plate */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-24" aria-labelledby="about-story-heading">
        <div className="grid items-start gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
          <div>
            <p className="mono-label flex items-center gap-3 text-white/55">
              <span aria-hidden="true" className="mono-hairline h-px w-12" />
              Our story
            </p>
            <h2 id="about-story-heading" className="mt-6 text-[clamp(1.8rem,3.4vw,2.8rem)] font-light leading-[1.14] tracking-[-0.02em]">
              One team,{' '}
              <span className="font-serif-display font-normal italic">both crafts.</span>
            </h2>
            {site.about.story.map((p, i) => (
              <p key={i} className="mt-6 text-pretty leading-[1.8] text-white/60">{p}</p>
            ))}

            {/* mission — quiet hairline panel */}
            <div className="mt-10 border border-white/10 p-6 sm:p-8">
              <h3 className="mono-label text-white/55">Our mission</h3>
              <p className="mt-4 text-pretty leading-[1.8] text-white/85">{site.about.mission}</p>
            </div>
          </div>

          <div className="lg:sticky lg:top-24">
            <div className="relative aspect-[16/11] w-full overflow-hidden border border-white/10">
              {publicFileExists('/images/site/about-studio.jpg') ? (
                <Image
                  src="/images/site/about-studio.jpg"
                  alt="Inside the ASTA AGENCY studio: storyboards on the wall and camera equipment ready for a shoot"
                  fill
                  sizes="(max-width: 1024px) 100vw, 45vw"
                  className="mono-img object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white/[0.06] via-transparent to-white/[0.03]">
                  <span className="mono-label text-white/40">Studio photograph pending</span>
                </div>
              )}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 to-transparent" />
            </div>
            <p className="mono-label mt-5 flex items-center gap-3 text-white/40" aria-hidden="true">
              <span aria-hidden="true" className="mono-hairline h-px w-8" />
              Inside the studio
            </p>
          </div>
        </div>
      </section>

      {/* values — hairline grid, mono indices */}
      <section className="border-y border-white/10 bg-white/[0.015]" aria-labelledby="about-values-heading">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            What we value
          </p>
          <h2 id="about-values-heading" className="mt-6 text-[clamp(1.8rem,3.4vw,2.8rem)] font-light leading-[1.14] tracking-[-0.02em]">
            How the studio{' '}
            <span className="font-serif-display font-normal italic">thinks.</span>
          </h2>
          <div className="mt-12 grid gap-px overflow-hidden border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
            {site.about.values.map((v, i) => (
              <article key={v.title} className="group bg-black p-6 transition-colors duration-500 hover:bg-[#0a0a0a] sm:p-7">
                <div className="flex items-center justify-between">
                  <span className="mono-label text-white/40">{String(i + 1).padStart(2, '0')}</span>
                  <span aria-hidden="true" className="h-px w-8 bg-white/15 transition-colors duration-300 group-hover:bg-white/40" />
                </div>
                <h3 className="mt-6 text-[0.95rem] font-medium leading-snug text-white">{v.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-white/50">{v.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* approach + why-us + CTA */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-24" aria-labelledby="about-approach-heading">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
          <div>
            <p className="mono-label flex items-center gap-3 text-white/55">
              <span aria-hidden="true" className="mono-hairline h-px w-12" />
              Working philosophy
            </p>
            <h2 id="about-approach-heading" className="mt-6 text-[clamp(1.8rem,3.4vw,2.8rem)] font-light leading-[1.14] tracking-[-0.02em]">
              Deliberate,{' '}
              <span className="font-serif-display font-normal italic">visible</span> work.
            </h2>
            <p className="mt-6 text-pretty leading-[1.8] text-white/60">{site.about.approach}</p>
            <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Link
                href="/contact"
                data-testid="about-cta-contact"
                className="group inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[0.78rem] font-semibold uppercase tracking-[0.16em] text-black transition-colors duration-300 hover:bg-white/85"
              >
                Discuss your project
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
          <dl className="grid content-start gap-px overflow-hidden border border-white/10 bg-white/10 sm:grid-cols-2">
            {site.intro.whyUs.map((w, i) => (
              <div key={w.title} className="bg-black p-6">
                <span className="mono-label text-white/40" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <dt className="mt-3 text-[0.9rem] font-medium text-white">{w.title}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-white/50">{w.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </div>
  )
}
