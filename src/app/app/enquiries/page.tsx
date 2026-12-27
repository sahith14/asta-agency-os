'use client'

import { useEffect, useState, useCallback, FormEvent } from 'react'
import { api, fmtDateTime } from '@/lib/client'
import { useMe } from '@/components/app-shell'
import { useToast } from '@/hooks/use-toast'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import Link from 'next/link'
import { Inbox, Loader2, Mail, Phone, Building2, Search, Trash2, FileText, RefreshCw } from 'lucide-react'
import { MessageDispatchButtons } from '@/components/message-dispatch-buttons'

interface Enquiry {
  id: string
  reference: string
  name: string
  email: string | null
  phone: string | null
  companyName: string | null
  service: string
  market: string | null
  budget: string | null
  timeline: string | null
  message: string
  contactMethod: string
  status: string
  notes: string | null
  emailStatus: string
  emailError: string | null
  emailSentAt: string | null
  emailAttempts: number
  emailLastAttemptAt: string | null
  lastContactedAt: string | null
  nextFollowUpAt: string | null
  createdAt: string
}

const EMAIL_STATUS_BADGE: Record<string, string> = {
  SENT: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  FAILED: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  NOT_CONFIGURED: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  PENDING: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
}

const STATUSES = ['NEW', 'IN_PROGRESS', 'FOLLOW_UP', 'QUALIFIED', 'CONVERTED', 'CLOSED'] as const

const STATUS_BADGE: Record<string, string> = {
  NEW: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
  IN_PROGRESS: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  FOLLOW_UP: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
  QUALIFIED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  CONVERTED: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/35',
  CLOSED: 'bg-[#181818] text-[#737373] border-[#292929]',
}

export default function EnquiriesPage() {
  const { me } = useMe()
  const { toast } = useToast()
  const roles = me?.roles?.length ? me.roles : (me ? [me.role] : [])
  const canDelete = roles.some(r => ['OWNER', 'AGENCY_ADMIN'].includes(r))
  const canRetryEmail = roles.some(r => ['OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER'].includes(r))

  const [enquiries, setEnquiries] = useState<Enquiry[] | null>(null)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [statusFilter, setStatusFilter] = useState('all')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Enquiry | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [retryingEmail, setRetryingEmail] = useState(false)

  const load = useCallback(() => {
    const params = new URLSearchParams({ pageSize: '100' })
    if (statusFilter !== 'all') params.set('status', statusFilter)
    if (q.trim()) params.set('q', q.trim())
    api<{ enquiries: Enquiry[]; countsByStatus: Record<string, number> }>(`/api/enquiries?${params}`)
      .then(d => {
        setEnquiries(d.enquiries)
        setCounts(d.countsByStatus ?? {})
        setError(null)
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load enquiries'))
  }, [statusFilter, q])

  useEffect(() => {
    const t = setTimeout(load, 150)
    return () => clearTimeout(t)
  }, [load])

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!selected) return
    const fd = new FormData(e.currentTarget)
    const followUp = String(fd.get('nextFollowUpAt') ?? '').trim()
    const notesRaw = String(fd.get('notes') ?? '')
    setSaving(true)
    try {
      await api(`/api/enquiries/${selected.id}`, {
        method: 'PATCH',
        body: {
          status: String(fd.get('status') ?? selected.status),
          notes: notesRaw.trim() ? notesRaw.trim() : null,
          nextFollowUpAt: followUp ? new Date(followUp + 'T09:00:00').toISOString() : null,
        },
      })
      toast({ title: 'Enquiry updated', description: selected.reference })
      setSelected(null)
      load()
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  async function onDelete(enq: Enquiry) {
    setDeleting(true)
    try {
      await api(`/api/enquiries/${enq.id}`, { method: 'DELETE' })
      toast({ title: 'Enquiry deleted', description: enq.reference })
      setSelected(null)
      load()
    } catch (err) {
      toast({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    } finally {
      setDeleting(false)
    }
  }

  async function onRetryEmail(enq: Enquiry) {
    setRetryingEmail(true)
    try {
      const res = await api<{ ok: boolean; status: string; error: string | null; enquiry: Enquiry }>(
        `/api/enquiries/${enq.id}/retry-email`,
        { method: 'POST' },
      )
      if (res.enquiry) setSelected(res.enquiry)
      load()
      if (res.ok) {
        toast({ title: 'Email delivered', description: `${enq.reference} sent to asta@astaportal.online.` })
      } else {
        toast({
          title: res.status === 'NOT_CONFIGURED' ? 'Email provider not configured' : 'Email delivery failed',
          description: res.error ?? 'Check provider configuration and try again.',
          variant: 'destructive',
        })
      }
    } catch (err) {
      toast({ title: 'Retry failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    } finally {
      setRetryingEmail(false)
    }
  }

  const totalAll = Object.values(counts).reduce((a, b) => a + b, 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Inbox className="h-6 w-6 text-primary" /> Website Enquiries
          </h1>
          <p className="text-sm text-muted-foreground">
            Leads submitted via the public configurator and contact form ({totalAll} total).
          </p>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {STATUSES.map(s => (
          <Card
            key={s}
            className={`cursor-pointer transition-colors ${statusFilter === s ? 'border-primary' : 'hover:border-primary/40'}`}
            onClick={() => setStatusFilter(prev => prev === s ? 'all' : s)}
          >
            <CardContent className="pt-4 pb-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{s.replaceAll('_', ' ')}</p>
              <p className="text-2xl font-bold mt-1">{counts[s] ?? 0}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search name, company, email, reference…"
            className="pl-8"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map(s => <SelectItem key={s} value={s}>{s.replaceAll('_', ' ')}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Failed to load enquiries</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!error && !enquiries && (
        <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      )}

      {enquiries && enquiries.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No enquiries match the current filter.
          </CardContent>
        </Card>
      )}

      {enquiries && enquiries.length > 0 && (
        <div className="space-y-3">
          {enquiries.map(enq => (
            <Card key={enq.id} className="hover:border-primary/40 transition-colors cursor-pointer" onClick={() => setSelected(enq)}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                      <span>{enq.name}</span>
                      <span className="text-xs font-mono font-normal text-muted-foreground">{enq.reference}</span>
                      <Badge className={STATUS_BADGE[enq.status] ?? ''} variant="secondary">{enq.status.replaceAll('_', ' ')}</Badge>
                      <Badge className={EMAIL_STATUS_BADGE[enq.emailStatus] ?? EMAIL_STATUS_BADGE.PENDING} variant="outline">
                        Email: {enq.emailStatus.replaceAll('_', ' ')}
                      </Badge>
                    </CardTitle>
                    <p className="text-xs text-muted-foreground mt-1">{enq.service} · Received {fmtDateTime(enq.createdAt)}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm text-foreground/90 line-clamp-2 whitespace-pre-wrap">{enq.message}</p>
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  {enq.companyName && <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" />{enq.companyName}</span>}
                  {enq.email && <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{enq.email}</span>}
                  {enq.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{enq.phone}</span>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={o => { if (!o) setSelected(null) }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name} <span className="font-mono text-sm font-normal text-muted-foreground">({selected.reference})</span></DialogTitle>
                <DialogDescription>{selected.service} · Preferred contact: {selected.contactMethod.replaceAll('_', ' ')}</DialogDescription>
              </DialogHeader>
              <div className="rounded-md border bg-muted/30 p-3 text-sm whitespace-pre-wrap">{selected.message}</div>
              {(selected.market || selected.budget || selected.timeline) && (
                <div className="grid grid-cols-1 gap-2 rounded-md border border-[#292929] bg-[#111111] p-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-[#737373] block uppercase tracking-wide text-[10px]">Market</span>
                    <span className="text-white">{selected.market === 'IN' ? 'India (INR)' : selected.market === 'GB' ? 'United Kingdom (GBP)' : '—'}</span>
                  </div>
                  <div>
                    <span className="text-[#737373] block uppercase tracking-wide text-[10px]">Budget</span>
                    <span className="text-white">{selected.budget || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[#737373] block uppercase tracking-wide text-[10px]">Timeline</span>
                    <span className="text-white">{selected.timeline || '—'}</span>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#292929] bg-[#111111] p-3 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[#A3A3A3] font-medium">Email notification</span>
                    <Badge className={EMAIL_STATUS_BADGE[selected.emailStatus] ?? EMAIL_STATUS_BADGE.PENDING} variant="outline">
                      {selected.emailStatus.replaceAll('_', ' ')}
                    </Badge>
                    <span className="text-[#737373]">Attempts: {selected.emailAttempts}</span>
                  </div>
                  {selected.emailSentAt && <p className="text-[#737373]">Delivered: {fmtDateTime(selected.emailSentAt)}</p>}
                  {selected.emailLastAttemptAt && !selected.emailSentAt && <p className="text-[#737373]">Last attempt: {fmtDateTime(selected.emailLastAttemptAt)}</p>}
                  {selected.emailError && <p className="text-amber-300 break-words">{selected.emailError}</p>}
                </div>
                {canRetryEmail && selected.emailStatus !== 'SENT' && (
                  <Button type="button" size="sm" variant="outline" disabled={retryingEmail} onClick={() => onRetryEmail(selected)}>
                    {retryingEmail ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
                    Retry Email
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  {selected.email && <a className="underline hover:text-foreground" href={`mailto:${selected.email}`}>{selected.email}</a>}
                  {selected.phone && <a className="underline hover:text-foreground" href={`tel:${selected.phone}`}>{selected.phone}</a>}
                  {selected.companyName && <span>{selected.companyName}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild size="sm" variant="default">
                    <Link href={`/app/proposals?enquiryId=${selected.id}`}>
                      <FileText className="h-3.5 w-3.5 mr-1" /> Build Quote
                    </Link>
                  </Button>
                  <MessageDispatchButtons
                    type="enquiry_reply"
                    phone={selected.phone}
                    email={selected.email}
                    context={{
                      clientName: selected.name,
                      projectName: selected.service,
                      contactName: me?.name,
                    }}
                  />
                </div>
              </div>
              <form onSubmit={onSave} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Status</Label>
                    <Select name="status" defaultValue={selected.status}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STATUSES.map(s => <SelectItem key={s} value={s}>{s.replaceAll('_', ' ')}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="enq-followup">Next follow-up</Label>
                    <Input id="enq-followup" name="nextFollowUpAt" type="date" defaultValue={selected.nextFollowUpAt ? selected.nextFollowUpAt.slice(0, 10) : ''} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="enq-notes">Internal notes</Label>
                  <Textarea id="enq-notes" name="notes" rows={3} maxLength={4000} defaultValue={selected.notes ?? ''} placeholder="Call summary, proposal status, quote amount…" />
                </div>
                <DialogFooter className="flex-wrap gap-2 sm:justify-between">
                  {canDelete ? (
                    <Button type="button" variant="destructive" size="sm" disabled={deleting} onClick={() => onDelete(selected)}>
                      {deleting ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Trash2 className="h-4 w-4 mr-1" />}
                      Delete
                    </Button>
                  ) : <span />}
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => setSelected(null)}>Cancel</Button>
                    <Button type="submit" disabled={saving}>
                      {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes
                    </Button>
                  </div>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
