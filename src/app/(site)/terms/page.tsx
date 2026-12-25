import type { Metadata } from 'next'
import Link from 'next/link'
import { site } from '@/lib/site-content'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: `The terms that govern use of the ${site.company.name} website, client portal and services.`,
}

const LAST_UPDATED = '29 October 2026'

const SECTIONS: Array<{ n: string; title: string; body: string[] }> = [
  {
    n: '01',
    title: 'About these terms',
    body: [
      `These terms govern your use of the ${site.company.name} website, the self-service account you can create on it, and the client portal connected to it. By using the site or creating an account you agree to them. If you have a signed project contract with us, that contract takes precedence for anything it covers.`,
    ],
  },
  {
    n: '02',
    title: 'Our services',
    body: [
      'We design and build websites and digital products, and we plan, film and edit video content. Work is agreed per project: every engagement starts with a scoped proposal that sets out deliverables, timelines, revision rounds and fees. Anything not written into that proposal is not part of the engagement.',
    ],
  },
  {
    n: '03',
    title: 'Your account',
    body: [
      'You can create a client-portal account to follow your projects, deliveries and invoices. You agree to give accurate information, to keep your password confidential, and to be responsible for activity carried out through your account. Tell us promptly if you suspect unauthorised access — we will revoke active sessions and help you secure the account. We may suspend accounts that are misused or that breach these terms.',
      'Team (staff) accounts are provisioned by us at our discretion; they cannot be self-registered.',
    ],
  },
  {
    n: '04',
    title: 'Acceptable use',
    body: [
      'Use the site and portal lawfully. Do not attempt to gain unauthorised access to any part of the platform, probe or scan it, scrape content, disrupt other users, or upload material you do not have the rights to. Accounts exist to collaborate on your projects — nothing else.',
    ],
  },
  {
    n: '05',
    title: 'Fees and payment',
    body: [
      'Fees are as agreed in your project proposal or contract. Invoices follow the payment terms stated on them. If an invoice remains unpaid past its due date we may pause the affected work until the account is settled.',
    ],
  },
  {
    n: '06',
    title: 'Intellectual property',
    body: [
      'On full payment for your project, you own the final deliverables we created for you, as set out in your contract. We retain the right to show completed work in our portfolio and case studies unless you ask us in writing not to. The website itself, our processes and our tools remain ours.',
    ],
  },
  {
    n: '07',
    title: 'Liability',
    body: [
      'We deliver our services with reasonable skill and care, but we do not guarantee particular business outcomes such as traffic, rankings or sales. To the extent permitted by law, our total liability for any claim connected to the services is limited to the fees you paid us for the project concerned.',
    ],
  },
  {
    n: '08',
    title: 'Changes and contact',
    body: [
      'We may update these terms as the service evolves; the current version is always the one published on this page. Questions? Email us at ' + site.company.email + '.',
    ],
  },
]

export default function TermsPage() {
  return (
    <div className="site-mono relative bg-black text-white">
      {/* Masthead — monochrome legal */}
      <section className="relative overflow-hidden border-b border-white/10 pt-28" aria-labelledby="terms-heading">
        <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <p className="mono-label flex items-center gap-3 text-white/55">
            <span aria-hidden="true" className="mono-hairline h-px w-12" />
            Legal
          </p>
          <h1 id="terms-heading" className="mt-6 max-w-3xl text-balance text-[clamp(2.4rem,5.5vw,4.5rem)] font-light leading-[1.06] tracking-[-0.03em]">
            Terms of{' '}
            <span className="font-serif-display font-normal italic">service.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-pretty text-base leading-relaxed text-white/60 sm:text-lg">
            The agreement between you and {site.company.name} when you use this
            website, create an account or work with us through the client portal.
          </p>
        </div>
      </section>

      {/* Numbered legal sections — hairline-indexed, single reading column */}
      <section className="mx-auto max-w-3xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
        <div className="divide-y divide-white/10">
          {SECTIONS.map(s => (
            <article key={s.n} className="grid gap-4 py-8 sm:grid-cols-[4.5rem_1fr] sm:gap-8" aria-labelledby={`terms-${s.n}`}>
              <span className="mono-label text-white/40" aria-hidden="true">{s.n}</span>
              <div>
                <h2 id={`terms-${s.n}`} className="text-xl font-light tracking-[-0.01em] text-white">{s.title}</h2>
                {s.body.map((p, i) => (
                  <p key={i} className="mt-3 text-pretty leading-[1.8] text-white/60">{p}</p>
                ))}
              </div>
            </article>
          ))}
        </div>
        <p className="mt-10 border-t border-white/10 pt-6 text-sm text-white/45">
          Last updated {LAST_UPDATED}. Related:{' '}
          <Link href="/privacy" className="underline underline-offset-4 transition-colors hover:text-white">Privacy Policy</Link>
          {' '}·{' '}
          <Link href="/contact" className="underline underline-offset-4 transition-colors hover:text-white">Contact us</Link>
        </p>
      </section>
    </div>
  )
}
