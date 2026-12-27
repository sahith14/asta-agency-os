import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Layers, Target, Users, Zap, type LucideIcon } from 'lucide-react'
import { publicFileExists } from '@/lib/site-media'
import { site } from '@/lib/site-content'

export const metadata: Metadata = {
  title: 'About Us',
  description: 'ASTA AGENCY is a creative studio with three service lines — websites, video production and video editing — delivered by one accountable team, built around long-term client relationships.',
  alternates: { canonical: '/about' },
}

const VALUE_ICONS: LucideIcon[] = [Layers, Zap, Users, Target]

/**
 * ABOUT — premium monochrome dark editorial redesign matching /services and
 * the approved About page reference. Uses real site.about copy, existing
 * monochrome studio & editing photography, and existing working destinations.
 */
export default function AboutPage() {
  const hasStudioPhoto = publicFileExists('/images/site/about-studio.jpg')
  const hasEditingPhoto = publicFileExists('/images/site/service-editing.png')

  return (
    <div className="site-mono relative min-h-screen overflow-x-clip bg-[#080808] text-white">
      {/* ── 1. HERO — ABOUT ASTA ──────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-white/[0.08] pt-28 lg:pt-32" aria-labelledby="about-heading">
        {/* Subtle monochrome flowing silk curves behind the hero */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
          viewBox="0 0 1440 540"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="asta-about-hero-wave" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="rgba(255,255,255,0)" />
              <stop offset="50%" stopColor="rgba(255,255,255,0.1)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          </defs>
          <path d="M 380 0 C 560 90, 620 220, 740 0 L 1440 0 L 1440 120 C 1100 180, 680 120, 380 0 Z" fill="url(#asta-about-hero-wave)" opacity="0.35" />
          <path d="M 360 360 C 560 120, 720 40, 860 -10" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" fill="none" />
          <path d="M 1020 540 C 1180 420, 1340 330, 1460 280" stroke="rgba(255,255,255,0.12)" strokeWidth="1" fill="none" />
        </svg>

        <div className="relative mx-auto max-w-[1380px] px-5 pb-14 pt-6 sm:px-8 lg:px-10 lg:pb-16 lg:pt-8">
          <div className="grid items-center gap-10 lg:grid-cols-[1.04fr_0.96fr] lg:gap-12">
            <div>
              <p className="flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#A3A3A3]">
                <span aria-hidden="true" className="block h-px w-8 bg-white/35" />
                About us
              </p>
              <h1
                id="about-heading"
                className="mt-5 font-dharma text-[clamp(2.9rem,5.4vw,4.9rem)] font-bold uppercase leading-[0.94] tracking-[0.01em] text-white"
              >
                The studio behind your website and your film.
              </h1>
              <p className="mt-5 max-w-md text-pretty text-[0.98rem] leading-[1.68] text-[#A3A3A3] sm:text-[1.04rem]">
                {site.company.foundedLine}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-5">
                <Link
                  href="/services"
                  className="group inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-black transition-colors duration-200 hover:bg-[#e5e5e5]"
                >
                  Our services
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex h-11 items-center gap-1.5 text-[0.72rem] font-semibold uppercase tracking-[0.15em] text-[#A3A3A3] transition-colors duration-200 hover:text-white"
                >
                  Get in touch
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[18px] border border-white/[0.14] bg-[#111111]">
              {hasStudioPhoto ? (
                <Image
                  src="/images/site/about-studio.jpg"
                  alt="Inside the ASTA AGENCY studio: storyboards on the wall and camera equipment ready for a shoot"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 46vw"
                  className="object-cover grayscale contrast-[1.06]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#121212]">
                  <span className="text-xs uppercase tracking-[0.2em] text-[#737373]">Studio photograph</span>
                </div>
              )}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <p aria-hidden="true" className="absolute bottom-4 left-5 flex items-center gap-2.5 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-white/85">
                <span className="block h-px w-5 bg-white/55" />
                Inside the studio
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. OUR STORY ──────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-[1380px] px-5 py-14 sm:px-8 lg:px-10 lg:py-16" aria-labelledby="about-story-heading">
        <div className="grid items-center gap-10 lg:grid-cols-[1.04fr_0.96fr] lg:gap-14">
          <div>
            <p className="flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#A3A3A3]">
              <span aria-hidden="true" className="block h-px w-8 bg-white/35" />
              Our story
            </p>
            <h2
              id="about-story-heading"
              className="mt-4 font-dharma text-[clamp(2.3rem,4.2vw,3.7rem)] font-bold uppercase leading-[0.96] tracking-[0.01em] text-white"
            >
              One team, both crafts.
            </h2>
            <div className="mt-5 space-y-4">
              {site.about.story.map((p, i) => (
                <p key={i} className="text-pretty text-[0.95rem] leading-[1.74] text-[#A3A3A3]">
                  {p}
                </p>
              ))}
            </div>
          </div>

          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[18px] border border-white/[0.14] bg-[#111111]">
            {hasEditingPhoto ? (
              <Image
                src="/images/site/service-editing.png"
                alt="ASTA AGENCY editor colour grading and finishing video footage in the studio"
                fill
                sizes="(max-width: 1024px) 100vw, 46vw"
                className="object-cover grayscale contrast-[1.06]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#121212]">
                <span className="text-xs uppercase tracking-[0.2em] text-[#737373]">Production studio</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── 3. OUR MISSION ────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-[1380px] px-5 pb-14 sm:px-8 lg:px-10 lg:pb-16" aria-labelledby="about-mission-heading">
        <div className="relative overflow-hidden rounded-[20px] border border-white/[0.14] bg-[#0c0c0c] px-6 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-11">
          {/* Subtle monochrome curved light ribbon */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 h-full w-[58%] opacity-70"
            viewBox="0 0 640 220"
            fill="none"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="asta-mission-glow" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(255,255,255,0)" />
                <stop offset="55%" stopColor="rgba(255,255,255,0.16)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.03)" />
              </linearGradient>
              <linearGradient id="asta-mission-edge" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(255,255,255,0)" />
                <stop offset="50%" stopColor="rgba(255,255,255,0.52)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.1)" />
              </linearGradient>
            </defs>
            <path d="M 40 220 C 240 210, 420 95, 640 20 L 640 220 Z" fill="url(#asta-mission-glow)" opacity="0.55" />
            <path d="M 40 220 C 240 210, 420 95, 640 20" stroke="url(#asta-mission-edge)" strokeWidth="1.4" fill="none" />
            <path d="M 110 220 C 290 198, 460 112, 640 58" stroke="rgba(255,255,255,0.16)" strokeWidth="1" fill="none" />
          </svg>

          <div className="relative z-10 max-w-2xl">
            <p
              id="about-mission-heading"
              className="flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#A3A3A3]"
            >
              <span aria-hidden="true" className="block h-px w-6 bg-white/35" />
              Our mission
            </p>
            <p className="mt-4 text-pretty text-[1.08rem] font-normal leading-[1.65] text-white sm:text-[1.22rem]">
              {site.about.mission}
            </p>
          </div>
        </div>
      </section>

      {/* ── 4. WORKING PHILOSOPHY ─────────────────────────────────────────── */}
      <section className="border-t border-white/[0.08]" aria-labelledby="about-approach-heading">
        <div className="mx-auto max-w-[1380px] px-5 py-12 sm:px-8 lg:px-10 lg:py-14">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
            <div className="max-w-2xl">
              <p className="flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#A3A3A3]">
                <span aria-hidden="true" className="block h-px w-8 bg-white/35" />
                Working philosophy
              </p>
              <h2
                id="about-approach-heading"
                className="mt-4 font-dharma text-[clamp(2.2rem,3.8vw,3.4rem)] font-bold uppercase leading-[0.96] tracking-[0.01em] text-white"
              >
                Deliberate, visible work.
              </h2>
              <p className="mt-4 text-pretty text-[0.95rem] leading-[1.7] text-[#A3A3A3]">
                {site.about.approach}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3.5">
              <Link
                href="/contact"
                data-testid="about-cta-contact"
                className="group inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-black transition-colors duration-200 hover:bg-[#e5e5e5]"
              >
                Discuss your project
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <Link
                href="/portfolio"
                className="inline-flex h-11 items-center justify-center rounded-full border border-white/25 bg-[#111111] px-6 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-white transition-colors duration-200 hover:border-white/55 hover:bg-[#1a1a1a]"
              >
                See our work
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5. HOW THE STUDIO THINKS ──────────────────────────────────────── */}
      <section className="border-t border-white/[0.08]" aria-labelledby="about-values-heading">
        <div className="mx-auto max-w-[1380px] px-5 pb-20 pt-12 sm:px-8 lg:px-10 lg:pb-24 lg:pt-14">
          <p
            id="about-values-heading"
            className="flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#A3A3A3]"
          >
            <span aria-hidden="true" className="block h-px w-8 bg-white/35" />
            How the studio thinks
          </p>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {site.about.values.map((v, i) => {
              const Icon = VALUE_ICONS[i] ?? Layers
              return (
                <article
                  key={v.title}
                  className="group flex flex-col rounded-[18px] border border-white/[0.12] bg-[#0d0d0d] p-6 transition-colors duration-200 hover:border-white/[0.24] hover:bg-[#121212]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-white transition-colors duration-200 group-hover:border-white/20">
                    <Icon className="h-[1.15rem] w-[1.15rem]" strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  <span className="mt-5 text-[0.68rem] font-semibold tracking-[0.18em] text-[#737373]">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3 className="mt-1.5 font-dharma text-[1.45rem] font-bold uppercase leading-[1.02] tracking-[0.015em] text-white">
                    {v.title}
                  </h3>
                  <p className="mt-2.5 text-[0.86rem] leading-[1.6] text-[#9a9a9a]">
                    {v.body}
                  </p>
                </article>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
