import type { Metadata } from 'next'
import localFont from 'next/font/local'
import { Manrope } from 'next/font/google'
import { MonoHeader } from '@/components/site/mono-header'
import { MobileGlassDock } from '@/components/site/mobile-glass-dock'
import { MonoFooter } from '@/components/site/mono/footer'
import { ProjectConfigurator } from '@/components/site/configurator/configurator'
import { MarketDefaultHydrator } from '@/components/site/pricing/market-default-hydrator'
import { loadPublicSettings } from '@/lib/public-settings'
import { site } from '@/lib/site-content'

export const dynamic = 'force-dynamic'

/* ─────────────────────────────────────────────────────────────────────────────
 * DHARMA GOTHIC × MANROPE — public-site typography (task MONO-3)
 *
 * The actual Dharma Gothic E W01 webfont files are bundled locally in
 * src/fonts and served through next/font/local (self-hosted, preloaded,
 * zero external requests) — Light 300 / Bold 700 / Heavy 900. Manrope, the
 * body face, ships via next/font/google. Both are attached as CSS variables
 * on the .site-scope wrapper ONLY: the internal Portal (/app, /portal) and
 * the auth screens sit outside this layout and never receive these
 * variables, so their typography stays exactly as it was.
 * ───────────────────────────────────────────────────────────────────────── */
const dharmaGothic = localFont({
  src: [
    { path: '../../fonts/DharmaGothicE-Light.woff2', weight: '300', style: 'normal' },
    { path: '../../fonts/DharmaGothicE-Bold.woff2', weight: '700', style: 'normal' },
    { path: '../../fonts/DharmaGothicE-Heavy.woff2', weight: '900', style: 'normal' },
  ],
  variable: '--font-dharma',
  display: 'swap',
})

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  display: 'swap',
})

export async function generateMetadata(): Promise<Metadata> {
  const settings = await loadPublicSettings()
  return {
    title: {
      default: `${settings.agencyName} — ${site.company.tagline}`,
      template: `%s · ${settings.agencyName}`,
    },
    description: site.company.valueProposition,
  }
}

export default async function PublicSiteLayout({ children }: { children: React.ReactNode }) {
  const publicSettings = await loadPublicSettings()
  return (
    <div
      className={
        /* font variable classes scope Dharma Gothic + Manrope to the public
           site subtree; every rule that consumes them lives under .site-scope */
        `${dharmaGothic.variable} ${manrope.variable} ` +
        'site-scope relative flex min-h-screen flex-col bg-background text-foreground'
      }
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[80] focus:rounded-md focus:bg-electric focus:px-4 focus:py-2 focus:text-black"
      >
        Skip to content
      </a>
      {/* MONO-2: the monochrome chrome serves every public page — left logo,
          centred Home/About/Services/Work/Contact, white "Open ASTA Portal ↗"
          pill on the right (the existing /login route). */}
      <MonoHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      {/* MONO-2: monochrome footer on every public page */}
      <MonoFooter agencyName={publicSettings.agencyName} supportEmail={publicSettings.supportEmail} />
      {/* Apply Founder default market (IN / GB) for new visitors without overriding manual choices */}
      <MarketDefaultHydrator defaultMarket={publicSettings.defaultMarket} />
      {/* Mobile-only iPhone / Instagram Liquid Glass floating bottom dock */}
      <MobileGlassDock />
      {/* Genuine enquiry experience — available from every public page.
          Wrapped in .site-mono so the drawer's semantic tokens (including
          --electric/--blush accents) resolve to the black-and-white system. */}
      <div className="site-mono">
        <ProjectConfigurator />
      </div>
    </div>
  )
}
