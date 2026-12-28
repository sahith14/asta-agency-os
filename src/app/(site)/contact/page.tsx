import type { Metadata } from 'next'
import { Mail, Phone, MapPin, ClipboardList, Search, PenLine, Rocket } from 'lucide-react'
import { EnquiryForm } from '@/components/site/enquiry-form'
import { loadPublicSettings } from '@/lib/public-settings'
import { site, CONTACT_PLACEHOLDERS } from '@/lib/site-content'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Tell us about your project — website, web app, or video production. No account required; every enquiry is reviewed by a real person.',
  alternates: { canonical: '/contact' },
}

const NEXT_STEPS = [
  { icon: ClipboardList, title: 'We review it', body: 'A real person reads every enquiry, usually the same working day.' },
  { icon: Search, title: 'We clarify', body: 'We reply using your preferred contact method with a few questions or a call proposal.' },
  { icon: PenLine, title: 'You get a proposal', body: 'A written scope, schedule and price — you decide in your own time.' },
  { icon: Rocket, title: 'Work begins', body: 'Once approved, your project runs through our tracked process with visible progress.' },
]

/**
 * CONTACT — monochrome page (task MONO-2) hosting the EXISTING enquiry form
 * untouched (its tokens resolve dark inside .site-mono). Direct contact
 * details render only when real; the privacy notice anchor (#privacy —
 * deep-linked from the footer) is preserved.
 */
export default async function ContactPage() {
  const publicSettings = await loadPublicSettings()
  const displayEmail = publicSettings.supportEmail || (!CONTACT_PLACEHOLDERS.email ? site.company.email : null)
  return (
    <div className="site-mono relative bg-black text-white">
      {/* masthead */}
      <section className="relative overflow-hidden border-b border-white/10 pt-28" aria-labelledby="contact-heading">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-0 h-72 w-72 rounded-full bg-white/[0.05] blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Contact
          </p>
          <h1 id="contact-heading" className="mt-6 max-w-3xl text-balance text-[clamp(2.4rem,5.5vw,4.5rem)] font-light leading-[1.06] tracking-[-0.03em]">
            Discuss your{' '}
            <span className="font-serif-display font-normal italic">project.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-pretty text-base leading-relaxed text-white/60 sm:text-lg">
            {site.contact.intro}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-20" aria-labelledby="enquiry-heading">
        <div className="grid gap-14 lg:grid-cols-[1.5fr_1fr] lg:gap-20">
          <div>
            <h2 id="enquiry-heading" className="sr-only">Enquiry form</h2>
            <EnquiryForm />
          </div>

          <aside className="space-y-12">
            {/* Direct contact — honest hairline rows */}
            <div>
              <h2 className="mono-label flex items-center gap-3 text-white/55">
                Prefer direct contact?
                <span aria-hidden="true" className="mono-hairline h-px w-8" />
              </h2>
              <div className="mt-5 overflow-hidden border border-white/10">
                <ul className="divide-y divide-white/10">
                  {displayEmail ? (
                    <li className="flex items-center gap-3 px-5 py-4">
                      <Mail className="h-4 w-4 shrink-0 text-white/50" aria-hidden="true" />
                      <a href={`mailto:${displayEmail}`} className="text-sm text-white/85 transition-colors hover:text-white hover:underline">
                        {displayEmail}
                      </a>
                    </li>
                  ) : null}
                  {CONTACT_PLACEHOLDERS.phone ? null : (
                    <li className="flex items-center gap-3 px-5 py-4">
                      <Phone className="h-4 w-4 shrink-0 text-white/50" aria-hidden="true" />
                      <a href={`tel:${site.company.phone.replace(/\s+/g, '')}`} className="text-sm text-white/85 transition-colors hover:text-white hover:underline">
                        {site.company.phone}
                      </a>
                    </li>
                  )}
                  <li className="flex items-start gap-3 px-5 py-4">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-white/50" aria-hidden="true" />
                    <span className="text-sm text-white/60">{site.company.location}</span>
                  </li>
                </ul>
                {(!displayEmail || CONTACT_PLACEHOLDERS.phone) && (
                  <p className="border-t border-white/10 px-5 py-4 text-sm leading-relaxed text-white/50">
                    The enquiry form is the fastest way to reach us — we review
                    every message and reply using the contact method you choose.
                  </p>
                )}
                <p className="border-t border-white/10 px-5 py-4 text-xs leading-relaxed text-white/45">
                  Team member? Use the{' '}
                  <a href="/login" className="underline transition-colors hover:text-white">
                    login page
                  </a>{' '}
                  to reach your workspace.
                </p>
              </div>
            </div>

            {/* What happens next — hairline numbered spine */}
            <div>
              <h2 className="mono-label flex items-center gap-3 text-white/55">
                What happens next
                <span aria-hidden="true" className="mono-hairline h-px w-8" />
              </h2>
              <ol className="relative mt-6 space-y-6 border-l border-white/15 pl-7">
                {NEXT_STEPS.map((s, i) => (
                  <li key={s.title} className="relative">
                    <span
                      aria-hidden="true"
                      className="mono-label absolute -left-[2.35rem] flex h-6 w-6 items-center justify-center rounded-full border border-white/30 bg-black text-[0.55rem] text-white/85"
                    >
                      {i + 1}
                    </span>
                    <p className="flex items-center gap-2 text-sm font-medium text-white/90">
                      <s.icon className="h-4 w-4 text-white/60" aria-hidden="true" />
                      {s.title}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-white/50">{s.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </div>
      </section>

      {/* privacy notice — deep-linked as /contact#privacy */}
      <section id="privacy" className="scroll-mt-24 border-t border-white/10 bg-white/[0.015]" aria-labelledby="privacy-heading">
        <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-16">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Privacy
          </p>
          <h2 id="privacy-heading" className="mt-5 text-2xl font-light tracking-[-0.01em]">
            Privacy notice
          </h2>
          <p className="mt-4 max-w-3xl text-pretty text-sm leading-relaxed text-white/55">{site.contact.privacy}</p>
          <p className="mt-4 max-w-3xl text-pretty text-sm leading-relaxed text-white/55">
            Consent wording: by ticking the consent box you agree that {site.company.legalName} may
            store the details you submit and use them to respond to your enquiry. You can withdraw
            consent at any time by contacting us.
          </p>
        </div>
      </section>
    </div>
  )
}
