'use client'

import { Suspense, useCallback, useEffect, useState, FormEvent } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { api, fmtDate } from '@/lib/client'
import { formatProposalMoney } from '@/lib/proposals-format'
import { useToast } from '@/hooks/use-toast'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { FileText, Loader2, Plus, Search } from 'lucide-react'

interface ProposalRow {
  id: string
  reference: string
  version: number
  title: string
  clientName: string
  companyName: string | null
  market: string
  currency: string
  grandTotal: number
  recurringSubtotal: number
  depositAmount: number
  status: string
  expiryDate: string | null
  acceptedAt: string | null
  createdAt: string
  _count?: { items: number }
}

const STATUSES = ['DRAFT', 'SENT', 'VIEWED', 'ACCEPTED', 'DECLINED', 'REVOKED', 'SUPERSEDED'] as const

const BADGE_CLS: Record<string, string> = {
  DRAFT: 'bg-muted text-muted-foreground',
  SENT: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
  VIEWED: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200',
  ACCEPTED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  DECLINED: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
  REVOKED: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
  SUPERSEDED: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
}

function ProposalsInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()
  const enquiryIdParam = searchParams.get('enquiryId')

  const [proposals, setProposals] = useState<ProposalRow[] | null>(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)

  const [title, setTitle] = useState('')
  const [clientName, setClientName] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [market, setMarket] = useState<'IN' | 'GB'>('GB')
  const [enquiryId, setEnquiryId] = useState<string | undefined>(undefined)

  const load = useCallback(() => {
    const params = new URLSearchParams()
    if (statusFilter !== 'all') params.set('status', statusFilter)
    if (q.trim()) params.set('q', q.trim())
    api<{ proposals: ProposalRow[] }>(`/api/proposals?${params}`)
      .then(d => {
        setProposals(d.proposals)
        setError(null)
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load proposals'))
  }, [statusFilter, q])

  useEffect(() => {
    const t = setTimeout(load, 150)
    return () => clearTimeout(t)
  }, [load])

  // Auto-open prefilled draft dialog when coming from /app/enquiries "Build Quote"
  useEffect(() => {
    if (!enquiryIdParam) return
    api<{ enquiry: { id: string; name: string; email: string | null; phone: string | null; companyName: string | null; service: string; message: string } }>(`/api/enquiries/${enquiryIdParam}`)
      .then(d => {
        const e = d.enquiry
        setEnquiryId(e.id)
        setTitle(`${e.service} Proposal`)
        setClientName(e.name)
        setClientEmail(e.email ?? '')
        setClientPhone(e.phone ?? '')
        setCompanyName(e.companyName ?? '')
        setMarket(/\+91|INR|₹|india/i.test(`${e.phone ?? ''} ${e.service} ${e.message}`) ? 'IN' : 'GB')
        setCreateOpen(true)
      })
      .catch(() => {
        toast({ title: 'Could not load enquiry details', variant: 'destructive' })
      })
  }, [enquiryIdParam, toast])

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    setCreating(true)
    try {
      const res = await api<{ proposal: { id: string; reference: string } }>('/api/proposals', {
        method: 'POST',
        body: {
          enquiryId,
          title: title.trim() || 'Creative Production Proposal',
          clientName: clientName.trim() || 'Client',
          clientEmail: clientEmail.trim() || null,
          clientPhone: clientPhone.trim() || null,
          companyName: companyName.trim() || null,
          market,
          depositPercent: 50,
        },
      })
      toast({ title: 'Draft proposal created', description: res.proposal.reference })
      setCreateOpen(false)
      router.push(`/app/proposals/${res.proposal.id}`)
    } catch (err) {
      toast({ title: 'Failed to create proposal', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" /> Proposals &amp; Quotes
          </h1>
          <p className="text-sm text-muted-foreground">
            Build branded quotes directly from the live INR/GBP pricing catalogue with Accept-to-Kickoff automation.
          </p>
        </div>
        <Button onClick={() => { setEnquiryId(undefined); setCreateOpen(true) }}>
          <Plus className="h-4 w-4 mr-1.5" /> New Proposal
        </Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search reference, title, client…" className="pl-8" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44" aria-label="Filter proposals by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Failed to load proposals</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!error && !proposals && <div className="space-y-2">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-20" />)}</div>}

      {proposals && proposals.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No proposals yet. Create one here or click <strong>Build Quote</strong> on an enquiry.
          </CardContent>
        </Card>
      )}

      {proposals && proposals.length > 0 && (
        <div className="space-y-3">
          {proposals.map(p => (
            <Link key={p.id} href={`/app/proposals/${p.id}`} className="block">
              <Card className="hover:border-primary/40 transition-colors">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                        <span>{p.title}</span>
                        <span className="text-xs font-mono font-normal text-muted-foreground">{p.reference} · v{p.version}</span>
                        <Badge className={BADGE_CLS[p.status] ?? ''} variant="secondary">{p.status}</Badge>
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-1">
                        {p.clientName}{p.companyName ? ` (${p.companyName})` : ''} · {p.market === 'IN' ? 'India (INR)' : 'UK (GBP)'} · {p._count?.items ?? 0} item(s) · Valid until {fmtDate(p.expiryDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold">{formatProposalMoney(p.grandTotal, p.currency)}</p>
                      {p.recurringSubtotal > 0 && (
                        <p className="text-xs text-muted-foreground">+ {formatProposalMoney(p.recurringSubtotal, p.currency)}/mo</p>
                      )}
                      <p className="text-[11px] text-muted-foreground">Deposit: {formatProposalMoney(p.depositAmount, p.currency)}</p>
                    </div>
                  </div>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{enquiryId ? 'Build Quote from Enquiry' : 'New Draft Proposal'}</DialogTitle>
            <DialogDescription>
              No client or project records are created until the client accepts the issued proposal.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="np-title">Proposal title</Label>
              <Input id="np-title" required value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Monthly Reels & Brand Photography" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="np-client">Client / contact name</Label>
                <Input id="np-client" required value={clientName} onChange={e => setClientName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="np-company">Business / company</Label>
                <Input id="np-company" value={companyName} onChange={e => setCompanyName(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="np-email">Email</Label>
                <Input id="np-email" type="email" value={clientEmail} onChange={e => setClientEmail(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="np-phone">Phone (for WhatsApp)</Label>
                <Input id="np-phone" value={clientPhone} onChange={e => setClientPhone(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Market &amp; pricing catalogue</Label>
              <Select value={market} onValueChange={v => setMarket(v as 'IN' | 'GB')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="IN">India — INR (₹) / GST optional</SelectItem>
                  <SelectItem value="GB">United Kingdom — GBP (£) / VAT optional</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                Create Draft &amp; Open Editor
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function ProposalsPage() {
  return (
    <Suspense fallback={<div className="space-y-3"><Skeleton className="h-10 w-64" /><Skeleton className="h-40" /></div>}>
      <ProposalsInner />
    </Suspense>
  )
}
