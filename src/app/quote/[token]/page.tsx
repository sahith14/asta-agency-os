'use client'

import { useEffect, useState, FormEvent } from 'react'
import { useParams } from 'next/navigation'
import { CheckCircle2, Loader2, Printer, ShieldAlert } from 'lucide-react'
import { formatProposalMoney } from '@/lib/proposals-format'

interface QuoteItem {
  id: string
  name: string
  description: string | null
  isCustom: boolean
  unitPrice: number
  quantity: number
  discount: number
  unit: string
  recurring: boolean
  lineSubtotal: number
  lineTotal: number
}

interface PublicQuoteResponse {
  state: string
  message?: string
  agency?: {
    name: string
    email: string | null
    phone: string | null
    address: string | null
    taxId: string | null
  }
  proposal?: {
    reference: string
    version: number
    status: string
    title: string
    clientName: string
    clientEmail: string | null
    clientPhone: string | null
    companyName: string | null
    market: string
    currency: string
    oneTimeSubtotal: number
    recurringSubtotal: number
    discountAmount: number
    taxEnabled: boolean
    taxLabel: string | null
    taxRate: number
    taxAmount: number
    grandTotal: number
    depositPercent: number
    depositAmount: number
    balanceAmount: number
    scope: string | null
    deliverablesSummary: string | null
    timeline: string | null
    revisionTerms: string | null
    paymentTerms: string | null
    additionalTerms: string | null
    issueDate: string | null
    expiryDate: string | null
    acceptedAt: string | null
    acceptedByName: string | null
    items: QuoteItem[]
  }
}

function fmtDateShort(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function PublicQuotePage() {
  const { token } = useParams<{ token: string }>()
  const [data, setData] = useState<PublicQuoteResponse | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [acceptName, setAcceptName] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function load() {
    try {
      const res = await fetch(`/api/public/quote/${encodeURIComponent(token)}`, { cache: 'no-store' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setData({ state: json.state ?? 'ERROR', message: json.message ?? json.error ?? 'Proposal unavailable.' })
        return
      }
      setData(json)
      if (json.proposal?.clientName && !acceptName) {
        setAcceptName(json.proposal.clientName)
      }
      setLoadErr(null)
    } catch {
      setLoadErr('Could not load this proposal. Please check your connection.')
    }
  }

  useEffect(() => {
    load()
  }, [token])

  async function onAccept(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(null)
    try {
      const res = await fetch(`/api/public/quote/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientName: acceptName.trim(), accepted }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Could not record acceptance')
      setShowConfirm(false)
      await load()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Acceptance failed')
    } finally {
      setBusy(false)
    }
  }

  if (loadErr) {
    return (
      <div className="min-h-screen bg-white text-black flex items-center justify-center p-6">
        <div className="max-w-md border border-black/15 p-8 text-center">
          <ShieldAlert className="h-8 w-8 mx-auto mb-3" />
          <h1 className="text-xl font-semibold">Connection Error</h1>
          <p className="mt-2 text-sm text-black/60">{loadErr}</p>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-white text-black flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-black/50" />
      </div>
    )
  }

  if (!data.proposal) {
    return (
      <div className="min-h-screen bg-white text-black flex items-center justify-center p-6">
        <div className="max-w-md border border-black/20 p-10 text-center space-y-3">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-black/50">ASTA AGENCY</p>
          <h1 className="text-2xl font-bold tracking-tight">
            {data.state === 'EXPIRED' ? 'Proposal expired' : data.state === 'REVOKED' ? 'Proposal revoked' : data.state === 'SUPERSEDED' ? 'Updated version available' : 'Proposal unavailable'}
          </h1>
          <p className="text-sm leading-relaxed text-black/60">{data.message}</p>
        </div>
      </div>
    )
  }

  const p = data.proposal
  const agency = data.agency ?? { name: 'ASTA AGENCY', email: null, phone: null, address: null, taxId: null }
  const oneTimeItems = p.items.filter(i => !i.recurring)
  const recurringItems = p.items.filter(i => i.recurring)
  const money = (v: number) => formatProposalMoney(v, p.currency)
  const isAccepted = p.status === 'ACCEPTED' || Boolean(p.acceptedAt)

  return (
    <div className="min-h-screen bg-white text-black">
      {/* Screen-only action bar */}
      <div className="print:hidden sticky top-0 z-20 border-b border-black/15 bg-black text-white">
        <div className="mx-auto max-w-4xl px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs tracking-[0.14em] uppercase font-semibold">
            {agency.name} <span className="text-white/50 ml-2">{p.reference} · v{p.version}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 border border-white/30 px-3 py-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.12em] hover:bg-white hover:text-black transition-colors"
            >
              <Printer className="h-3.5 w-3.5" /> Download PDF / Print
            </button>
            {!isAccepted && (
              <a
                href="#accept-proposal"
                className="inline-flex items-center bg-white text-black px-3 py-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.12em] hover:bg-white/90 transition-colors"
              >
                Accept Proposal
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Printable monochrome proposal sheet */}
      <main className="mx-auto max-w-4xl px-6 py-10 sm:px-10 sm:py-12 space-y-10 print:py-4 print:px-0 print:max-w-none">
        {/* Letterhead */}
        <header className="border-b-2 border-black pb-6 flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-black/55">{agency.name}</p>
            <h1 className="mt-2 font-display text-5xl sm:text-6xl uppercase tracking-tight leading-none">{p.title}</h1>
            <p className="mt-2 text-xs uppercase tracking-[0.14em] text-black/55">
              Proposal {p.reference} · Version {p.version} · {p.market === 'IN' ? 'India (INR)' : 'United Kingdom (GBP)'}
            </p>
          </div>
          <div className="text-left sm:text-right text-xs text-black/70 space-y-1">
            {agency.email && <p>{agency.email}</p>}
            {agency.phone && <p>{agency.phone}</p>}
            {agency.address && <p className="max-w-xs">{agency.address}</p>}
            {agency.taxId && <p className="font-mono text-[11px]">{agency.taxId}</p>}
            <p className="pt-2 font-semibold uppercase tracking-[0.12em] text-black">
              Status: {isAccepted ? 'Accepted' : p.status}
            </p>
          </div>
        </header>

        {/* Accepted confirmation banner */}
        {isAccepted && (
          <div className="border-2 border-black p-5 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold uppercase tracking-[0.1em]">Proposal Accepted</p>
              <p className="text-sm text-black/75">
                Recorded acceptance for <strong>{p.acceptedByName}</strong> on {fmtDateShort(p.acceptedAt)} (Version {p.version}).
                Our team has received confirmation and will follow up with next steps and your deposit invoice.
              </p>
            </div>
          </div>
        )}

        {/* Prepared for / Dates */}
        <section className="grid gap-6 sm:grid-cols-2 border-b border-black/15 pb-6 text-sm">
          <div className="space-y-1">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black/50">Prepared for</p>
            <p className="font-semibold text-base">{p.clientName}</p>
            {p.companyName && <p className="text-black/80">{p.companyName}</p>}
            {p.clientEmail && <p className="text-black/65">{p.clientEmail}</p>}
            {p.clientPhone && <p className="text-black/65">{p.clientPhone}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4 sm:text-right">
            <div>
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black/50">Issued</p>
              <p className="mt-1 font-medium">{fmtDateShort(p.issueDate)}</p>
            </div>
            <div>
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black/50">Valid until</p>
              <p className="mt-1 font-medium">{fmtDateShort(p.expiryDate)}</p>
            </div>
          </div>
        </section>

        {/* Scope */}
        {(p.scope || p.deliverablesSummary) && (
          <section className="space-y-4">
            {p.scope && (
              <div>
                <h2 className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-black/55 mb-2">Scope of Work</h2>
                <p className="text-sm leading-relaxed text-black/85 whitespace-pre-wrap">{p.scope}</p>
              </div>
            )}
            {p.deliverablesSummary && (
              <div>
                <h2 className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-black/55 mb-2">Deliverables Summary</h2>
                <p className="text-sm leading-relaxed text-black/85 whitespace-pre-wrap">{p.deliverablesSummary}</p>
              </div>
            )}
          </section>
        )}

        {/* Line items table — One-time */}
        {oneTimeItems.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-black/55">One-Time Project Items</h2>
            <div className="overflow-x-auto border border-black/20">
              <table className="w-full text-sm">
                <thead className="border-b border-black/20 bg-black/[0.03] text-[0.65rem] uppercase tracking-[0.14em] text-black/65">
                  <tr>
                    <th className="text-left p-3 font-semibold">Service / Item</th>
                    <th className="text-right p-3 font-semibold">Qty</th>
                    <th className="text-right p-3 font-semibold">Unit Price</th>
                    <th className="text-right p-3 font-semibold">Discount</th>
                    <th className="text-right p-3 font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {oneTimeItems.map(it => (
                    <tr key={it.id}>
                      <td className="p-3 align-top">
                        <p className="font-medium">{it.name}{it.isCustom ? <span className="ml-2 text-[10px] uppercase tracking-wider text-black/45">Custom</span> : null}</p>
                        {it.description && <p className="text-xs text-black/60 mt-0.5 leading-relaxed">{it.description}</p>}
                      </td>
                      <td className="p-3 text-right align-top whitespace-nowrap">{it.quantity} <span className="text-xs text-black/50">/ {it.unit}</span></td>
                      <td className="p-3 text-right align-top whitespace-nowrap">{money(it.unitPrice)}</td>
                      <td className="p-3 text-right align-top whitespace-nowrap">{it.discount > 0 ? `−${money(it.discount)}` : '—'}</td>
                      <td className="p-3 text-right align-top font-semibold whitespace-nowrap">{money(it.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Line items table — Monthly Recurring */}
        {recurringItems.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-black/55">Monthly Recurring Retainers</h2>
            <div className="overflow-x-auto border border-black/20">
              <table className="w-full text-sm">
                <thead className="border-b border-black/20 bg-black/[0.03] text-[0.65rem] uppercase tracking-[0.14em] text-black/65">
                  <tr>
                    <th className="text-left p-3 font-semibold">Retainer / Service</th>
                    <th className="text-right p-3 font-semibold">Qty</th>
                    <th className="text-right p-3 font-semibold">Monthly Rate</th>
                    <th className="text-right p-3 font-semibold">Discount</th>
                    <th className="text-right p-3 font-semibold">Per Month</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {recurringItems.map(it => (
                    <tr key={it.id}>
                      <td className="p-3 align-top">
                        <p className="font-medium">{it.name}</p>
                        {it.description && <p className="text-xs text-black/60 mt-0.5 leading-relaxed">{it.description}</p>}
                      </td>
                      <td className="p-3 text-right align-top whitespace-nowrap">{it.quantity}</td>
                      <td className="p-3 text-right align-top whitespace-nowrap">{money(it.unitPrice)}/mo</td>
                      <td className="p-3 text-right align-top whitespace-nowrap">{it.discount > 0 ? `−${money(it.discount)}` : '—'}</td>
                      <td className="p-3 text-right align-top font-semibold whitespace-nowrap">{money(it.lineTotal)}/mo</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Financial Summary */}
        <section className="flex justify-end">
          <div className="w-full max-w-sm border border-black/20 p-5 space-y-2.5 text-sm">
            {p.oneTimeSubtotal > 0 && (
              <div className="flex justify-between">
                <span className="text-black/65">One-time subtotal</span>
                <span>{money(p.oneTimeSubtotal)}</span>
              </div>
            )}
            {p.recurringSubtotal > 0 && (
              <div className="flex justify-between">
                <span className="text-black/65">Monthly recurring</span>
                <span>{money(p.recurringSubtotal)}/mo</span>
              </div>
            )}
            {p.discountAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-black/65">Discount</span>
                <span>−{money(p.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-black/65">
                {p.taxEnabled ? `${p.taxLabel ?? 'Tax'} (${p.taxRate}%)` : 'Tax'}
              </span>
              <span>{p.taxEnabled ? money(p.taxAmount) : 'Not applied'}</span>
            </div>
            <div className="border-t border-black pt-2.5 flex justify-between text-base font-bold">
              <span>{p.oneTimeSubtotal > 0 ? 'Total' : 'First Month Total'}</span>
              <span>{money(p.grandTotal)}</span>
            </div>
            <div className="border-t border-black/15 pt-2.5 space-y-1 text-xs">
              <div className="flex justify-between font-semibold">
                <span>Deposit due ({p.depositPercent}%)</span>
                <span>{money(p.depositAmount)}</span>
              </div>
              <div className="flex justify-between text-black/65">
                <span>Remaining balance</span>
                <span>{money(p.balanceAmount)}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Terms */}
        <section className="grid gap-6 sm:grid-cols-2 border-t border-black/15 pt-6 text-xs leading-relaxed text-black/75">
          {p.timeline && (
            <div>
              <h3 className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black mb-1">Timeline</h3>
              <p className="whitespace-pre-wrap">{p.timeline}</p>
            </div>
          )}
          {p.revisionTerms && (
            <div>
              <h3 className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black mb-1">Revisions</h3>
              <p className="whitespace-pre-wrap">{p.revisionTerms}</p>
            </div>
          )}
          {p.paymentTerms && (
            <div>
              <h3 className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black mb-1">Payment Terms</h3>
              <p className="whitespace-pre-wrap">{p.paymentTerms}</p>
            </div>
          )}
          {p.additionalTerms && (
            <div>
              <h3 className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black mb-1">Additional Terms</h3>
              <p className="whitespace-pre-wrap">{p.additionalTerms}</p>
            </div>
          )}
        </section>

        {/* Online Acceptance Form (hidden on print) */}
        {!isAccepted && (
          <section id="accept-proposal" className="print:hidden border-2 border-black p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold uppercase tracking-[0.06em]">Accept Proposal</h2>
              <p className="text-xs text-black/60 mt-1">
                Recording acceptance for Proposal <strong>{p.reference}</strong> (Version {p.version}) — Deposit due on kickoff: <strong>{money(p.depositAmount)}</strong>.
                This creates a recorded online acceptance (not a third-party certified e-signature).
              </p>
            </div>

            {!showConfirm ? (
              <button
                type="button"
                onClick={() => setShowConfirm(true)}
                className="bg-black text-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-black/85 transition-colors"
              >
                Review &amp; Accept Proposal
              </button>
            ) : (
              <form onSubmit={onAccept} className="space-y-4 pt-2 border-t border-black/15">
                {err && <p className="text-xs font-medium text-red-700 border border-red-200 bg-red-50 px-3 py-2">{err}</p>}
                <div className="space-y-1.5">
                  <label htmlFor="accept-name" className="block text-[0.68rem] font-semibold uppercase tracking-[0.14em]">
                    Your full name
                  </label>
                  <input
                    id="accept-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={140}
                    value={acceptName}
                    onChange={e => setAcceptName(e.target.value)}
                    className="w-full max-w-md border border-black/30 px-3 py-2 text-sm focus:border-black focus:outline-none"
                  />
                </div>
                <label className="flex items-start gap-2.5 text-xs leading-relaxed text-black/80 cursor-pointer max-w-xl">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={e => setAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-black"
                  />
                  <span>
                    I confirm that I am authorised to approve this proposal ({p.reference} v{p.version}) and accept the stated scope, pricing, payment schedule and terms.
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={busy || !accepted || acceptName.trim().length < 2}
                    className="inline-flex items-center gap-2 bg-black text-white px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-40"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Confirm &amp; Accept Proposal
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowConfirm(false)}
                    className="border border-black/25 px-4 py-2.5 text-xs uppercase tracking-[0.12em]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        <footer className="border-t border-black/10 pt-4 text-[11px] text-black/45 flex flex-wrap justify-between gap-2">
          <span>{agency.name} — Creative Production Agency</span>
          <span>Reference {p.reference} · v{p.version}</span>
        </footer>
      </main>
    </div>
  )
}
