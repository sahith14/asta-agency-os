import Link from 'next/link'
import { ArrowUpRight, Download, Instagram, Linkedin, MapPin, Twitter } from 'lucide-react'
import { site, CONTACT_PLACEHOLDERS } from '@/lib/site-content'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MONO FOOTER (task MONO-2 — the close of every public page)
 * ─────────────────────────────────────────────────────────────────────────────
 * Near-black monochrome footer: top hairline, oversized ghost ASTA wordmark,
 * five columns (identity / navigation / the two real divisions / contact /
 * social) and a bottom bar with the privacy policy and copyright.
 * Honesty rules preserved: contact details render only when real (the
 * CONTACT_PLACEHOLDERS pattern), social profiles are muted outline icons
 * explicitly labelled "coming soon" with no invented URLs. Client Login and
 * Staff Login both point at the existing /login route (one auth system, role
 * decides the destination) — no new auth surface is invented.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const SOCIALS = [
  { label: 'Instagram', icon: Instagram, href: 'https://www.instagram.com/astavisuals/' },
  { label: 'LinkedIn', icon: Linkedin, href: null },
  { label: 'X', icon: Twitter, href: null },
]

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/about', label: 'About' },
  { href: '/services', label: 'Services' },
  { href: '/portfolio', label: 'Portfolio' },
  { href: '/contact', label: 'Contact' },
] as const

export function MonoFooter() {
  const year = new Date().getFullYear()

  return (
    <footer className="relative mt-auto overflow-hidden border-t border-white/10 bg-black text-white">
      {/* oversized ghost wordmark */}
      <p
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-6 left-0 select-none whitespace-nowrap text-[clamp(4rem,16vw,15rem)] font-light leading-none tracking-[-0.03em] text-white/[0.05]"
      >
        {site.company.name}
      </p>

      <div className="relative mx-auto max-w-7xl px-5 pb-28 pt-16 sm:px-8 lg:px-12 lg:pt-20">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-[1.3fr_0.9fr_1fr_1.1fr_0.8fr]">
          {/* identity */}
          <div>
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="relative flex h-8 w-[18px] items-stretch overflow-hidden rounded-[3px] shadow-[0_0_18px_rgba(255,255,255,0.18)]"
              >
                <span
                  className="h-full w-full"
                  style={{
                    background:
                      'linear-gradient(105deg, #f5f5f5 0%, #6a6a6a 32%, #e8e8e8 50%, #4a4a4a 70%, #d4d4d4 100%)',
                  }}
                />
                <span className="absolute inset-y-0 right-0 w-[2px] bg-white/90" />
              </span>
              <span className="text-[0.95rem] font-semibold tracking-[0.14em]">{site.company.name}</span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/55">
              {site.company.tagline}
            </p>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-white/40">
              {site.company.foundedLine}
            </p>
          </div>

          {/* navigation */}
          <nav aria-label="Footer">
            <h2 className="mono-label text-white/40">Navigation</h2>
            <ul className="mt-5 space-y-2.5 text-sm text-white/60">
              {NAV.map(l => (
                <li key={l.href}>
                  <Link href={l.href} className="transition-colors duration-300 hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* the real divisions */}
          <nav aria-label="Services">
            <h2 className="mono-label text-white/40">Services</h2>
            <ul className="mt-5 space-y-2.5 text-sm text-white/60">
              {site.divisions.map(d => (
                <li key={d.slug}>
                  <Link href={d.href} className="transition-colors duration-300 hover:text-white">
                    {d.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* contact — honest details only (placeholders stay hidden) */}
          <div>
            <h2 className="mono-label text-white/40">Contact</h2>
            <ul className="mt-5 space-y-2.5 text-sm text-white/60">
              {!CONTACT_PLACEHOLDERS.email && (
                <li>
                  <a href={`mailto:${site.company.email}`} className="transition-colors duration-300 hover:text-white">
                    {site.company.email}
                  </a>
                </li>
              )}
              {!CONTACT_PLACEHOLDERS.phone && (
                <li>
                  <a href={`tel:${site.company.phone.replace(/\s+/g, '')}`} className="transition-colors duration-300 hover:text-white">
                    {site.company.phone}
                  </a>
                </li>
              )}
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-white/40" aria-hidden="true" />
                <span>{site.company.location}</span>
              </li>
            </ul>

            {/* portal access — the real /login route for both audiences */}
            <h2 className="mono-label mt-8 text-white/40">Portal</h2>
            <ul className="mt-5 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 font-medium text-white/85 transition-colors duration-300 hover:text-white"
                >
                  Client Login
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-white/60 transition-colors duration-300 hover:text-white"
                >
                  Staff Login
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </div>

          {/* social — Instagram is real (@astavisuals); others honest placeholders */}
          <div>
            <h2 className="mono-label text-white/40">Social</h2>
            <div className="mt-5 flex gap-3">
              {SOCIALS.map(s =>
                s.href ? (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${s.label} — ${site.company.name}`}
                    title={`${s.label} — @astavisuals`}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/45 transition-colors duration-300 hover:border-white/40 hover:text-white"
                  >
                    <s.icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </a>
                ) : (
                  <span
                    key={s.label}
                    aria-label={`${s.label} (coming soon)`}
                    title={`${s.label} — coming soon`}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/45"
                  >
                    <s.icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </span>
                )
              )}
            </div>
          </div>
        </div>

        {/* bottom bar */}
        <div className="mt-16 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {site.company.legalName}</p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link href="/privacy" className="transition-colors duration-300 hover:text-white">
              Privacy policy
            </Link>
            <span aria-hidden="true">·</span>
            <Link href="/terms" className="transition-colors duration-300 hover:text-white">
              Terms
            </Link>
            <span aria-hidden="true">·</span>
            <span>Website &amp; video production studio</span>
          </p>

          {/* full project download — complete source + data + media package */}
          <a
            href="/asta-agency-os.zip"
            download="asta-agency-os.zip"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/15 px-3 transition-colors duration-300 hover:border-white/40 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download source
          </a>
        </div>
      </div>
    </footer>
  )
}
