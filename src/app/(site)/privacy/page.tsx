import type { Metadata } from 'next'
import Link from 'next/link'
import { site } from '@/lib/site-content'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: `How ${site.company.name} collects, uses and protects the information you share with us.`,
}

const LAST_UPDATED = '29 October 2026'

const SECTIONS: Array<{ n: string; title: string; body: string[] }> = [
  {
    n: '01',
    title: 'Overview',
    body: [
      `${site.company.name} runs this website and the client portal behind it. This policy explains what information we collect, why we collect it, how it is protected, and the choices you have. In short: we collect what we need to answer enquiries and deliver your projects, we never sell it, and passwords are stored only as cryptographic hashes.`,
    ],
  },
  {
    n: '02',
    title: 'What we collect',
    body: [
      'Enquiries. If you contact us through the site, we store the details you provide — your name, email, phone number, business name and message — so we can reply and prepare a proposal.',
      'Accounts. If you create a client-portal account, we store your name, email address, business name and a salted hash of your password. We never store your password in readable form.',
      'Project activity. When you work with us, the portal records the projects, deliverables, reviews, invoices and support tickets connected to your account, so the whole team — you included — can see where things stand.',
      'Technical essentials. To protect the forms from abuse we keep a short-lived, one-way-hashed identifier derived from your IP address. It cannot be reversed to identify you and is used for rate-limiting only.',
    ],
  },
  {
    n: '03',
    title: 'How we use it',
    body: [
      'We use your information to respond to enquiries, deliver and administer the services you have commissioned, operate and secure the portal, keep records we are legally required to keep, and — only where you have agreed — contact you about your project. We do not add you to marketing lists.',
    ],
  },
  {
    n: '04',
    title: 'How it is protected',
    body: [
      'Passwords are hashed with a salted scrypt function and are never visible to our team. Sessions are stored in HttpOnly cookies, password resets use single-use expiring tokens, and access to your account data requires an authenticated session that is verified on every request.',
    ],
  },
  {
    n: '05',
    title: 'Sharing',
    body: [
      'We do not sell your information and we do not share it with advertising networks. It is shared only with the people who need it to deliver your project, or where we are required to by law.',
    ],
  },
  {
    n: '06',
    title: 'Retention and your rights',
    body: [
      'We keep enquiry and project records for as long as needed to deliver the work and meet our legal obligations. You can ask us at any time to show you, correct, or delete the personal information we hold about you — email ' + site.company.email + ' and we will action it.',
    ],
  },
  {
    n: '07',
    title: 'Contact',
    body: [
      'Any question about this policy or your data: ' + site.company.email + '. Related reading: our Terms of Service.',
    ],
  },
]

export default function PrivacyPage() {
  return (
    <div className="site-mono relative bg-black text-white">
      {/* Masthead — monochrome legal */}
      <section className="relative overflow-hidden border-b border-white/10 pt-28" aria-labelledby="privacy-heading">
        <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Legal
          </p>
          <h1 id="privacy-heading" className="mt-6 max-w-3xl text-balance text-[clamp(2.4rem,5.5vw,4.5rem)] font-light leading-[1.06] tracking-[-0.03em]">
            Privacy{' '}
            <span className="font-serif-display font-normal italic">policy.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-pretty text-base leading-relaxed text-white/60 sm:text-lg">
            What {site.company.name} collects, why, and the control you have over
            it. Plain language, no dark patterns.
          </p>
        </div>
      </section>

      {/* Numbered legal sections — hairline-indexed, single reading column */}
      <section className="mx-auto max-w-3xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
        <div className="divide-y divide-white/10">
          {SECTIONS.map(s => (
            <article key={s.n} className="grid gap-4 py-8 sm:grid-cols-[4.5rem_1fr] sm:gap-8" aria-labelledby={`privacy-${s.n}`}>
              <span className="mono-label text-white/40" aria-hidden="true">{s.n}</span>
              <div>
                <h2 id={`privacy-${s.n}`} className="text-xl font-light tracking-[-0.01em] text-white">{s.title}</h2>
                {s.body.map((p, i) => (
                  <p key={i} className="mt-3 text-pretty leading-[1.8] text-white/60">{p}</p>
                ))}
              </div>
            </article>
          ))}
        </div>
        <p className="mt-10 border-t border-white/10 pt-6 text-sm text-white/45">
          Last updated {LAST_UPDATED}. Related:{' '}
          <Link href="/terms" className="underline underline-offset-4 transition-colors hover:text-white">Terms of Service</Link>
          {' '}·{' '}
          <Link href="/contact" className="underline underline-offset-4 transition-colors hover:text-white">Contact us</Link>
        </p>
      </section>
    </div>
  )
}
