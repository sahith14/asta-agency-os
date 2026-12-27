'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { api, fmtDate, fmtDateTime } from '@/lib/client'
import { calcTotalsClient, formatProposalMoney } from '@/lib/proposals-format'
import type { PricingCatalog } from '@/lib/public-pricing'
import { useToast } from '@/hooks/use-toast'
import { MessageDispatchButtons } from '@/components/message-dispatch-buttons'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  ArrowLeft, Ban, CheckCircle2, Copy, ExternalLink, FileText, GitBranch,
  Loader2, Plus, RefreshCw, Save, Send, Trash2, XCircle,
} from 'lucide-react'

interface ItemState {
  catalogItemId?: string | null
  isCustom: boolean
  name: string
  description: string
  unitPrice: number
  quantity: number
  discount: number
  unit: string
  recurring: boolean
}

interface ProposalData {
  id: string
  reference: string
  version: number
  enquiryId: string | null
  clientId: string | null
  projectId: string | null
  invoiceId: string | null
  status: string
  title: string
  clientName: string
  clientEmail: string | null
  clientPhone: string | null
  companyName: string | null
  market: 'IN' | 'GB'
  currency: 'INR' | 'GBP'
  discountAmount: number
  taxEnabled: boolean
  taxLabel: string | null
  taxRate: number
  depositPercent: number
  scope: string | null
  deliverablesSummary: string | null
  timeline: string | null
  revisionTerms: string | null
  paymentTerms: string | null
  additionalTerms: string | null
  internalNotes: string | null
  issueDate: string | null
  expiryDate: string | null
  acceptedAt: string | null
  acceptedByName: string | null
  items: Array<{
    id: string
    catalogItemId: string | null
    isCustom: boolean
    name: string
    description: string | null
    unitPrice: number
    quantity: number
    discount: number
    unit: string
    recurring: boolean
  }>
}

interface LinkedInfo {
  enquiry: { id: string; reference: string; status: string } | null
  client: { id: string; name: string } | null
  project: { id: string; reference: string; name: string; serviceType: string } | null
  invoice: { id: string; number: string; status: string; amount: number } | null
}

export default function ProposalEditorPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { toast } = useToast()

  const [proposal, setProposal] = useState<ProposalData | null>(null)
  const [linked, setLinked] = useState<LinkedInfo | null>(null)
  const [catalog, setCatalog] = useState<PricingCatalog | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [shareUrl, setShareUrl] = useState<string | null>(null)

  // Editable draft form state
  const [title, setTitle] = useState('')
  const [clientName, setClientName] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [market, setMarket] = useState<'IN' | 'GB'>('GB')
  const [taxEnabled, setTaxEnabled] = useState(false)
  const [taxLabel, setTaxLabel] = useState('VAT')
  const [taxRate, setTaxRate] = useState(20)
  const [depositPercent, setDepositPercent] = useState(50)
  const [globalDiscount, setGlobalDiscount] = useState(0)
  const [expiryDate, setExpiryDate] = useState('')
  const [scope, setScope] = useState('')
  const [deliverablesSummary, setDeliverablesSummary] = useState('')
  const [timeline, setTimeline] = useState('')
  const [revisionTerms, setRevisionTerms] = useState('')
  const [paymentTerms, setPaymentTerms] = useState('')
  const [additionalTerms, setAdditionalTerms] = useState('')
  const [internalNotes, setInternalNotes] = useState('')
  const [items, setItems] = useState<ItemState[]>([])
  const [selectedCatalogId, setSelectedCatalogId] = useState('')

  const hydrate = useCallback((p: ProposalData) => {
    setProposal(p)
    setTitle(p.title)
    setClientName(p.clientName)
    setClientEmail(p.clientEmail ?? '')
    setClientPhone(p.clientPhone ?? '')
    setCompanyName(p.companyName ?? '')
    setMarket(p.market === 'IN' ? 'IN' : 'GB')
    setTaxEnabled(p.taxEnabled)
    setTaxLabel(p.taxLabel ?? (p.market === 'IN' ? 'GST' : 'VAT'))
    setTaxRate(p.taxRate ?? (p.market === 'IN' ? 18 : 20))
    setDepositPercent(p.depositPercent)
    setGlobalDiscount(p.discountAmount)
    setExpiryDate(p.expiryDate ? new Date(p.expiryDate).toISOString().slice(0, 10) : '')
    setScope(p.scope ?? '')
    setDeliverablesSummary(p.deliverablesSummary ?? '')
    setTimeline(p.timeline ?? '')
    setRevisionTerms(p.revisionTerms ?? '')
    setPaymentTerms(p.paymentTerms ?? '')
    setAdditionalTerms(p.additionalTerms ?? '')
    setInternalNotes(p.internalNotes ?? '')
    setItems(
      p.items.map(i => ({
        catalogItemId: i.catalogItemId,
        isCustom: i.isCustom,
        name: i.name,
        description: i.description ?? '',
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        discount: i.discount,
        unit: i.unit,
        recurring: i.recurring,
      })),
    )
  }, [])

  const load = useCallback(() => {
    api<{ proposal: ProposalData; linked: LinkedInfo }>(`/api/proposals/${id}`)
      .then(d => {
        hydrate(d.proposal)
        setLinked(d.linked)
        setError(null)
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load proposal'))
  }, [id, hydrate])

  useEffect(() => {
    load()
    api<{ catalog: PricingCatalog }>('/api/pricing?all=1')
      .catch(() => api<{ catalog: PricingCatalog }>('/api/pricing'))
      .then(d => {
        if (d?.catalog) setCatalog(d.catalog)
      })
      .catch(() => {})
  }, [load])

  const currency: 'INR' | 'GBP' = market === 'IN' ? 'INR' : 'GBP'
  const money = (v: number) => formatProposalMoney(v, currency)
  const isDraft = proposal?.status === 'DRAFT'

  const totals = useMemo(
    () => calcTotalsClient(items, { taxEnabled, taxRate, depositPercent, globalDiscount }),
    [items, taxEnabled, taxRate, depositPercent, globalDiscount],
  )

  const flatCatalogItems = useMemo(() => {
    if (!catalog) return []
    return catalog.categories.flatMap(cat =>
      cat.items.map(item => ({ ...item, categoryName: cat.shortName })),
    )
  }, [catalog])

  function addCatalogItem() {
    const found = flatCatalogItems.find(i => i.id === selectedCatalogId)
    if (!found) return
    setItems(prev => [
      ...prev,
      {
        catalogItemId: found.id,
        isCustom: false,
        name: found.name,
        description: found.description,
        unitPrice: market === 'IN' ? found.priceInr : found.priceGbp,
        quantity: 1,
        discount: 0,
        unit: found.unit,
        recurring: found.recurring,
      },
    ])
    setSelectedCatalogId('')
  }

  function addCustomItem() {
    setItems(prev => [
      ...prev,
      {
        catalogItemId: null,
        isCustom: true,
        name: 'Custom line item',
        description: '',
        unitPrice: 0,
        quantity: 1,
        discount: 0,
        unit: 'project',
        recurring: false,
      },
    ])
  }

  function updateItem(idx: number, patch: Partial<ItemState>) {
    setItems(prev => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
  }

  function removeItem(idx: number) {
    setItems(prev => prev.filter((_, i) => i !== idx))
  }

  function onSwitchMarket(m: 'IN' | 'GB') {
    setMarket(m)
    setTaxLabel(m === 'IN' ? 'GST' : 'VAT')
    setTaxRate(m === 'IN' ? 18 : 20)
  }

  async function saveDraft(): Promise<boolean> {
    if (!proposal || !isDraft) return false
    setBusy(true)
    try {
      const res = await api<{ proposal: ProposalData }>(`/api/proposals/${id}`, {
        method: 'PATCH',
        body: {
          title: title.trim(),
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim() || null,
          clientPhone: clientPhone.trim() || null,
          companyName: companyName.trim() || null,
          market,
          taxEnabled,
          taxLabel: taxLabel.trim() || (market === 'IN' ? 'GST' : 'VAT'),
          taxRate: Number(taxRate) || 0,
          depositPercent: Number(depositPercent) || 0,
          discountAmount: Number(globalDiscount) || 0,
          expiryDate: expiryDate ? new Date(`${expiryDate}T23:59:59`).toISOString() : null,
          scope: scope.trim() || null,
          deliverablesSummary: deliverablesSummary.trim() || null,
          timeline: timeline.trim() || null,
          revisionTerms: revisionTerms.trim() || null,
          paymentTerms: paymentTerms.trim() || null,
          additionalTerms: additionalTerms.trim() || null,
          internalNotes: internalNotes.trim() || null,
          items: items.map(i => ({
            catalogItemId: i.catalogItemId ?? null,
            isCustom: i.isCustom,
            name: i.name.trim() || 'Item',
            description: i.description.trim() || null,
            unitPrice: Number(i.unitPrice) || 0,
            quantity: Number(i.quantity) || 1,
            discount: Number(i.discount) || 0,
            unit: i.unit || 'project',
            recurring: i.recurring,
          })),
        },
      })
      hydrate(res.proposal)
      toast({ title: 'Draft saved', description: res.proposal.reference })
      return true
    } catch (err) {
      toast({ title: 'Save failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function runAction(action: 'issue' | 'regenerateLink' | 'revoke' | 'decline' | 'newVersion') {
    if (action === 'issue' && isDraft) {
      const ok = await saveDraft()
      if (!ok) return
    }
    setBusy(true)
    try {
      const res = await api<{ proposal: ProposalData; url?: string }>(`/api/proposals/${id}`, {
        method: 'POST',
        body: { action, expiresInDays: 14 },
      })
      if (action === 'newVersion') {
        toast({ title: 'New draft version created', description: `${res.proposal.reference} (previous link invalidated)` })
        router.push(`/app/proposals/${res.proposal.id}`)
        return
      }
      if (res.url) {
        setShareUrl(res.url)
        toast({ title: action === 'issue' ? 'Proposal issued' : 'New share link generated', description: 'Copy or share the link now — raw tokens are never stored.' })
      } else {
        toast({ title: `Proposal ${action} completed` })
      }
      load()
    } catch (err) {
      toast({ title: 'Action failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Cannot open proposal</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => router.push('/app/proposals')}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back to proposals
        </Button>
      </Alert>
    )
  }

  if (!proposal) {
    return <div className="space-y-4"><Skeleton className="h-8 w-80" /><Skeleton className="h-64" /></div>
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Button variant="ghost" size="sm" className="mb-2 -ml-2" onClick={() => router.push('/app/proposals')}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Proposals
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2 flex-wrap">
              <FileText className="h-5 w-5 text-primary" />
              <span>{proposal.title}</span>
              <Badge variant="secondary">{proposal.status}</Badge>
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {proposal.reference} · Version {proposal.version} · {proposal.market === 'IN' ? 'India (INR)' : 'UK (GBP)'}
              {linked?.enquiry ? <> · Enquiry <span className="font-mono">{linked.enquiry.reference}</span> ({linked.enquiry.status})</> : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isDraft && (
              <>
                <Button variant="outline" size="sm" onClick={saveDraft} disabled={busy}>
                  <Save className="h-4 w-4 mr-1" /> Save Draft
                </Button>
                <Button size="sm" onClick={() => runAction('issue')} disabled={busy || items.length === 0}>
                  {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
                  Issue &amp; Generate Link
                </Button>
              </>
            )}
            {['SENT', 'VIEWED'].includes(proposal.status) && (
              <>
                <Button variant="outline" size="sm" onClick={() => runAction('regenerateLink')} disabled={busy}>
                  <RefreshCw className="h-4 w-4 mr-1" /> Regenerate Link
                </Button>
                <Button variant="outline" size="sm" onClick={() => runAction('newVersion')} disabled={busy}>
                  <GitBranch className="h-4 w-4 mr-1" /> New Version
                </Button>
                <Button variant="outline" size="sm" onClick={() => runAction('decline')} disabled={busy}>
                  <XCircle className="h-4 w-4 mr-1" /> Mark Declined
                </Button>
                <Button variant="outline" size="sm" className="text-destructive" onClick={() => runAction('revoke')} disabled={busy}>
                  <Ban className="h-4 w-4 mr-1" /> Revoke
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Shareable URL card (shown when freshly issued or regenerated) */}
      {shareUrl && (
        <Card className="border-primary/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Shareable Proposal Link (shown once)</CardTitle>
            <CardDescription>Raw tokens are never stored in the database — copy or dispatch this link now.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input readOnly value={shareUrl} className="font-mono text-xs flex-1 min-w-[220px]" />
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(shareUrl); toast({ title: 'Proposal link copied' }) }}>
                <Copy className="h-3.5 w-3.5 mr-1" /> Copy
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href={shareUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5 mr-1" /> Open / Print PDF
                </a>
              </Button>
            </div>
            <MessageDispatchButtons
              type="proposal_sent"
              phone={clientPhone}
              email={clientEmail}
              context={{
                clientName,
                projectName: title,
                quoteReference: `${proposal.reference} v${proposal.version}`,
                amountLabel: money(totals.grandTotal),
                dueDateLabel: expiryDate ? fmtDate(expiryDate) : null,
                proposalLink: shareUrl,
              }}
            />
          </CardContent>
        </Card>
      )}

      {/* Accepted Kickoff Summary */}
      {proposal.status === 'ACCEPTED' && (
        <Alert className="border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <AlertTitle>Accepted by {proposal.acceptedByName} on {fmtDateTime(proposal.acceptedAt)}</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3 mt-1">
            {linked?.client && <span>Client: <strong>{linked.client.name}</strong></span>}
            {linked?.project && (
              <Link href={`/app/projects/${linked.project.id}`} className="underline font-medium">
                Project: {linked.project.reference} ({linked.project.serviceType})
              </Link>
            )}
            {linked?.invoice && (
              <Link href="/app/finance" className="underline font-medium">
                Draft Deposit Invoice: {linked.invoice.number} ({linked.invoice.status})
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      {!isDraft && proposal.status !== 'ACCEPTED' && (
        <Alert>
          <AlertTitle>Immutable issued snapshot</AlertTitle>
          <AlertDescription>
            This proposal is <strong>{proposal.status}</strong>. Future pricing catalogue changes will not affect it. To revise terms or prices, click <strong>New Version</strong>.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {/* Client & Commercial Details */}
          <Card>
            <CardHeader><CardTitle className="text-base">Client &amp; Proposal Details</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Proposal Title</Label>
                <Input disabled={!isDraft} value={title} onChange={e => setTitle(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Client Name</Label>
                <Input disabled={!isDraft} value={clientName} onChange={e => setClientName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Company / Business</Label>
                <Input disabled={!isDraft} value={companyName} onChange={e => setCompanyName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input disabled={!isDraft} type="email" value={clientEmail} onChange={e => setClientEmail(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input disabled={!isDraft} value={clientPhone} onChange={e => setClientPhone(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Market / Currency</Label>
                <Select disabled={!isDraft} value={market} onValueChange={v => onSwitchMarket(v as 'IN' | 'GB')}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="IN">India — INR (₹)</SelectItem>
                    <SelectItem value="GB">United Kingdom — GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Valid Until</Label>
                <Input disabled={!isDraft} type="date" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          {/* Line Items */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Line Items (Live /app/pricing Snapshot)</CardTitle>
              <CardDescription>Catalog items are snapshotted into this proposal so future price updates never alter issued quotes.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isDraft && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
                  <Select value={selectedCatalogId} onValueChange={setSelectedCatalogId}>
                    <SelectTrigger className="flex-1 min-w-[220px]">
                      <SelectValue placeholder="Choose service from live pricing catalogue…" />
                    </SelectTrigger>
                    <SelectContent>
                      {flatCatalogItems.map(item => (
                        <SelectItem key={item.id} value={item.id}>
                          [{item.categoryName}] {item.name} — {formatProposalMoney(market === 'IN' ? item.priceInr : item.priceGbp, currency)}{item.recurring ? '/mo' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="button" size="sm" onClick={addCatalogItem} disabled={!selectedCatalogId}>
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add Service
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={addCustomItem}>
                    + Custom
                  </Button>
                </div>
              )}

              {items.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No items added yet.</p>
              ) : (
                <div className="space-y-3">
                  {items.map((it, idx) => (
                    <div key={idx} className="rounded-lg border p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                          <Input disabled={!isDraft} value={it.name} onChange={e => updateItem(idx, { name: e.target.value })} className="font-medium h-8" />
                          <Badge variant={it.recurring ? 'default' : 'outline'} className="shrink-0">
                            {it.recurring ? 'Monthly' : 'One-time'}
                          </Badge>
                          {it.isCustom && <Badge variant="secondary" className="shrink-0">Custom</Badge>}
                        </div>
                        {isDraft && (
                          <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => removeItem(idx)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      <Textarea
                        disabled={!isDraft}
                        rows={2}
                        placeholder="Item description…"
                        value={it.description}
                        onChange={e => updateItem(idx, { description: e.target.value })}
                        className="text-xs"
                      />
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                        <div className="space-y-1">
                          <Label className="text-[11px]">Unit Price ({currency})</Label>
                          <Input disabled={!isDraft} type="number" min={0} step="0.01" value={it.unitPrice} onChange={e => updateItem(idx, { unitPrice: parseFloat(e.target.value) || 0 })} className="h-8" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Qty</Label>
                          <Input disabled={!isDraft} type="number" min={0.01} step="0.01" value={it.quantity} onChange={e => updateItem(idx, { quantity: parseFloat(e.target.value) || 1 })} className="h-8" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Discount</Label>
                          <Input disabled={!isDraft} type="number" min={0} step="0.01" value={it.discount} onChange={e => updateItem(idx, { discount: parseFloat(e.target.value) || 0 })} className="h-8" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Billing</Label>
                          <Select disabled={!isDraft} value={it.recurring ? 'mo' : 'once'} onValueChange={v => updateItem(idx, { recurring: v === 'mo', unit: v === 'mo' ? 'month' : it.unit })}>
                            <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="once">One-time</SelectItem>
                              <SelectItem value="mo">Monthly</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1 text-right">
                          <Label className="text-[11px]">Line Total</Label>
                          <p className="h-8 flex items-center justify-end font-semibold">
                            {money(Math.max(0, it.unitPrice * it.quantity - it.discount))}{it.recurring ? '/mo' : ''}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Scope & Terms */}
          <Card>
            <CardHeader><CardTitle className="text-base">Scope, Timeline &amp; Terms</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Scope of Work</Label>
                <Textarea disabled={!isDraft} rows={3} value={scope} onChange={e => setScope(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Deliverables Summary</Label>
                <Textarea disabled={!isDraft} rows={2} value={deliverablesSummary} onChange={e => setDeliverablesSummary(e.target.value)} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Timeline</Label>
                  <Textarea disabled={!isDraft} rows={2} value={timeline} onChange={e => setTimeline(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Revision Terms</Label>
                  <Textarea disabled={!isDraft} rows={2} value={revisionTerms} onChange={e => setRevisionTerms(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Payment Terms</Label>
                  <Textarea disabled={!isDraft} rows={2} value={paymentTerms} onChange={e => setPaymentTerms(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Additional Terms</Label>
                  <Textarea disabled={!isDraft} rows={2} value={additionalTerms} onChange={e => setAdditionalTerms(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Internal Notes (NEVER shown to client)</Label>
                <Textarea disabled={!isDraft} rows={2} value={internalNotes} onChange={e => setInternalNotes(e.target.value)} />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sticky Commercial Summary */}
        <div className="space-y-6">
          <Card className="lg:sticky lg:top-6">
            <CardHeader>
              <CardTitle className="text-base">Commercial Summary</CardTitle>
              <CardDescription>{market === 'IN' ? 'India (INR) — GST configurable' : 'United Kingdom (GBP) — VAT configurable'}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="tax-toggle" className="text-xs font-medium">Apply {taxLabel}?</Label>
                  <Switch id="tax-toggle" disabled={!isDraft} checked={taxEnabled} onCheckedChange={setTaxEnabled} />
                </div>
                {taxEnabled && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Tax label</Label>
                      <Input disabled={!isDraft} className="h-8" value={taxLabel} onChange={e => setTaxLabel(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Rate (%)</Label>
                      <Input disabled={!isDraft} type="number" min={0} max={50} step="0.5" className="h-8" value={taxRate} onChange={e => setTaxRate(parseFloat(e.target.value) || 0)} />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Global Discount</Label>
                  <Input disabled={!isDraft} type="number" min={0} step="0.01" className="h-8" value={globalDiscount} onChange={e => setGlobalDiscount(parseFloat(e.target.value) || 0)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Deposit (%)</Label>
                  <Input disabled={!isDraft} type="number" min={0} max={100} className="h-8" value={depositPercent} onChange={e => setDepositPercent(parseFloat(e.target.value) || 0)} />
                </div>
              </div>

              <div className="space-y-2 border-t pt-3">
                {totals.oneTimeSubtotal > 0 && (
                  <div className="flex justify-between"><span className="text-muted-foreground">One-time subtotal</span><span>{money(totals.oneTimeSubtotal)}</span></div>
                )}
                {totals.recurringSubtotal > 0 && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Monthly recurring</span><span>{money(totals.recurringSubtotal)}/mo</span></div>
                )}
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span>−{money(totals.discountAmount)}</span></div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{taxEnabled ? `${taxLabel} (${taxRate}%)` : 'Tax'}</span>
                  <span>{taxEnabled ? money(totals.taxAmount) : 'Not applied'}</span>
                </div>
                <div className="flex justify-between border-t pt-2 text-base font-bold">
                  <span>{totals.basis === 'one_time' ? 'Total' : 'First Month Total'}</span>
                  <span>{money(totals.grandTotal)}</span>
                </div>
                <div className="flex justify-between text-xs font-semibold pt-1">
                  <span>Deposit due ({depositPercent}%)</span>
                  <span>{money(totals.depositAmount)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Remaining balance</span>
                  <span>{money(totals.balanceAmount)}</span>
                </div>
              </div>

              {isDraft && (
                <div className="flex flex-col gap-2 pt-2">
                  <Button variant="outline" onClick={saveDraft} disabled={busy}>
                    <Save className="h-4 w-4 mr-1.5" /> Save Draft
                  </Button>
                  <Button onClick={() => runAction('issue')} disabled={busy || items.length === 0}>
                    <Send className="h-4 w-4 mr-1.5" /> Issue &amp; Generate Share Link
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
