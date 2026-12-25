'use client'

import { useCallback, useEffect, useState, FormEvent } from 'react'
import Link from 'next/link'
import { api, fmtDate } from '@/lib/client'
import { StageBadge, STAGE_LABELS, STAGE_ORDER, SOCIAL_STATUS_LABELS } from '@/components/pipeline-status'
import { StatusBadge, PriorityBadge } from '@/components/status-badge'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Search, Film, AlertTriangle, Trash2, Loader2, Pencil } from 'lucide-react'
import { useMe } from '@/components/app-shell'
import { toast } from '@/hooks/use-toast'

/**
 * Videos tracker — every contracted video with its stage, crew, deadline and
 * social status. Rows group by monthly plan (or filter to one plan / stage).
 */

interface Emp { id: string; name: string }

interface Row {
  id: string; reference: string; number: number; title: string; status: string; priority: string; deadline: string | null
  projectId: string; videoProjectId: string
  editorId: string | null; videographerId: string | null; writerId: string | null
  project: { id: string; name: string; reference: string; client: { name: string } }
  videographer: Emp | null
  editor: Emp | null
  writer: Emp | null
  dop: Emp | null
  photographer: Emp | null
  qcReviewer: Emp | null
  socialManager: Emp | null
  socialContent: { status: string; suggestedPostDate: string | null; publishedUrl: string | null } | null
  _count: { versions: number; comments: number }
}

interface ProjectOption {
  id: string; name: string; client: { name: string }
  videoProject: { periodLabel: string | null } | null
}

const ALL_STATUSES = [...STAGE_ORDER, 'CANCELLED'] as const
const DEADLINE_EXEMPT = ['DELIVERED', 'CANCELLED', 'ARCHIVED', 'PUBLISHED']

/**
 * Read a deep-link query param once on mount. The URL bar is an external
 * system: the value is scheduled like an external event (timeout callback)
 * so the effect body itself never sets state synchronously, and the address
 * bar is cleaned via a DOM-only side effect. Returns [value, clear].
 */
function useDeepLinkParam(key: string) {
  const [value, setValue] = useState<string | null>(null)
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get(key)
    if (!v) return
    const t = setTimeout(() => setValue(v), 0)
    const url = new URL(window.location.href)
    url.searchParams.delete(key)
    const qs = url.searchParams.toString()
    window.history.replaceState({}, '', url.pathname + (qs ? `?${qs}` : ''))
    return () => clearTimeout(t)
  }, [key])
  return [value, () => setValue(null)] as const
}

function day(v: string | null): string {
  return v ? new Date(v).toISOString().slice(0, 10) : ''
}

function isOverdue(r: Row): boolean {
  return !!r.deadline && new Date(r.deadline) < new Date() && !DEADLINE_EXEMPT.includes(r.status)
}

function initials(name: string): string {
  return name.split(/\s+/).map(p => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || '?'
}

function CrewAvatar({ name, title }: { name: string; title: string }) {
  return (
    <span title={title} className="inline-flex">
      <Avatar className="h-6 w-6 border border-background -ml-1.5 first:ml-0">
        <AvatarFallback className="text-[10px] font-semibold bg-muted">{initials(name)}</AvatarFallback>
      </Avatar>
    </span>
  )
}

/* ── Delete — versions, comments and briefs go with the deliverable ──── */
function DeleteDeliverableButton({ row, onDeleted }: { row: Row; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function remove() {
    setBusy(true); setErr(null)
    try {
      await api(`/api/video/deliverables/${row.id}`, { method: 'DELETE' })
      onDeleted()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to delete')
      setBusy(false)
    }
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Delete deliverable ${row.title}`} title="Delete deliverable" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 text-destructive" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this video?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{row.title}&rdquo; ({row.reference}) will be removed together with its {row._count.versions} version{row._count.versions === 1 ? '' : 's'}, briefs and comments. Media assets stay on the project.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">Delete video</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/* ── Edit — title, stage (state machine), assignments, notes ─────────── */
interface DeliverableDetail {
  id: string; title: string; status: string; deadline: string | null
  videographer: { id: string; name: string } | null; editor: { id: string; name: string } | null
  writer: { id: string; name: string } | null
  internalNotes: string | null; blockers: string | null
}

function EditDeliverableButton({ row, isManager, onSaved }: { row: Row; isManager: boolean; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`Edit deliverable ${row.title}`} title="Edit deliverable">
          <Pencil className="h-3.5 w-3.5" />Edit
        </Button>
      </DialogTrigger>
      {open && <DeliverableEditDialog row={row} isManager={isManager} onClose={() => setOpen(false)} onSaved={onSaved} />}
    </Dialog>
  )
}

function DeliverableEditDialog({ row, isManager, onClose, onSaved }: { row: Row; isManager: boolean; onClose: () => void; onSaved: () => void }) {
  const [detail, setDetail] = useState<DeliverableDetail | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [team, setTeam] = useState<Array<{ id: string; name: string; role: string }>>([])
  const [status, setStatus] = useState(row.status)

  useEffect(() => {
    api<{ deliverable: DeliverableDetail }>(`/api/video/deliverables/${row.id}`)
      .then(d => setDetail(d.deliverable))
      .catch(e => setErr(e instanceof Error ? e.message : 'Failed to load deliverable'))
    api<{ employees: Array<{ id: string; name: string; role: string }> }>('/api/team?pageSize=100').then(d => setTeam(d.employees)).catch(() => {})
  }, [row.id])

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setErr(null); setBusy(true)
    const body: Record<string, unknown> = {
      title: String(fd.get('title') ?? ''),
      blockers: String(fd.get('blockers') ?? ''),
    }
    if (isManager) {
      const videographerId = String(fd.get('videographerId') ?? 'none')
      const editorId = String(fd.get('editorId') ?? 'none')
      const writerId = String(fd.get('writerId') ?? 'none')
      const deadline = String(fd.get('deadline') ?? '')
      body.videographerId = videographerId === 'none' ? null : videographerId
      body.editorId = editorId === 'none' ? null : editorId
      body.writerId = writerId === 'none' ? null : writerId
      body.deadline = deadline ? new Date(deadline + 'T09:00:00').toISOString() : null
      body.internalNotes = String(fd.get('internalNotes') ?? '')
    }
    try {
      await api(`/api/video/deliverables/${row.id}`, { method: 'PATCH', body })
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update deliverable')
      setBusy(false)
      return
    }
    if (status !== row.status) {
      const reason = String(fd.get('reason') ?? '').trim()
      try {
        await api(`/api/video/deliverables/${row.id}/transition`, { method: 'POST', body: { to: status, ...(reason ? { reason } : {}) } })
        toast({ title: 'Deliverable updated', description: `Video ${String(row.number).padStart(2, '0')} — stage is now ${STAGE_LABELS[status] ?? status}.` })
      } catch (e3) {
        toast({ title: 'Stage change not allowed', description: e3 instanceof Error ? e3.message : 'The transition was rejected — other edits were saved.', variant: 'destructive' })
      }
    } else {
      toast({ title: 'Deliverable updated', description: String(fd.get('title') ?? row.title) })
    }
    setBusy(false)
    onClose()
    onSaved()
  }

  const needsReason = status !== row.status && ['CANCELLED', 'DELIVERED'].includes(status)
  const fetching = !detail && !err

  return (
    <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Edit video</DialogTitle>
        <DialogDescription>Video {String(row.number).padStart(2, '0')} · {row.project.name} ({row.project.client.name})</DialogDescription>
      </DialogHeader>
      {fetching ? (
        <div className="flex items-center justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <form onSubmit={onSave} className="space-y-4">
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <div className="space-y-1.5">
            <Label htmlFor="dl-title">Title</Label>
            <Input id="dl-title" name="title" required maxLength={160} defaultValue={detail?.title ?? row.title} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Writer</Label>
              <Select name="writerId" defaultValue={detail?.writer?.id ?? row.writer?.id ?? 'none'} disabled={!isManager}>
                <SelectTrigger aria-label="Writer"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {team.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Videographer</Label>
              <Select name="videographerId" defaultValue={detail?.videographer?.id ?? row.videographer?.id ?? 'none'} disabled={!isManager}>
                <SelectTrigger aria-label="Videographer"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {team.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Editor</Label>
              <Select name="editorId" defaultValue={detail?.editor?.id ?? row.editor?.id ?? 'none'} disabled={!isManager}>
                <SelectTrigger aria-label="Editor"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {team.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dl-deadline">Deadline</Label>
              <Input id="dl-deadline" name="deadline" type="date" defaultValue={day(detail?.deadline ?? row.deadline)} disabled={!isManager} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Stage</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label="Stage"><SelectValue /></SelectTrigger>
              <SelectContent className="max-h-72">
                {ALL_STATUSES.map(s => <SelectItem key={s} value={s}>{STAGE_LABELS[s] ?? s}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Stage moves follow the production state machine — invalid moves are rejected by the server.</p>
          </div>
          {needsReason && (
            <div className="space-y-1.5">
              <Label htmlFor="dl-reason">{status === 'CANCELLED' ? 'Cancellation reason' : 'Delivery reference'} *</Label>
              <Input id="dl-reason" name="reason" required maxLength={200} placeholder={status === 'CANCELLED' ? 'Why this video is cancelled' : 'Final delivery reference'} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="dl-blockers">Blockers</Label>
            <Input id="dl-blockers" name="blockers" maxLength={200} defaultValue={detail?.blockers ?? ''} placeholder="Anything blocking this edit" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dl-notes">Internal notes</Label>
            <Textarea id="dl-notes" name="internalNotes" rows={3} maxLength={4000} defaultValue={detail?.internalNotes ?? ''} disabled={!isManager} />
            <p className="text-xs text-muted-foreground">Notes for the production team — never shown to the client.</p>
          </div>
          {!isManager && <p className="text-xs text-muted-foreground">Assignments, deadline and internal notes require a manager role.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
          </DialogFooter>
        </form>
      )}
    </DialogContent>
  )
}

/* ── Row ─────────────────────────────────────────────────────────────── */

function VideoRow({ r, canEditRow, canDelete, isManager, onSaved }: {
  r: Row; canEditRow: boolean; canDelete: boolean; isManager: boolean; onSaved: () => void
}) {
  const overdue = isOverdue(r)
  const crew = [r.writer, r.videographer, r.dop, r.editor, r.qcReviewer, r.socialManager].filter(Boolean) as Array<{ id: string; name: string }>
  return (
    <Card className={`hover:border-primary/40 transition-colors ${overdue ? 'border-rose-300' : ''}`}>
      <CardContent className="py-4 flex items-center gap-3">
        <Link href={`/app/video/deliverables/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3">
          <span className="text-lg font-bold text-primary/90 w-8 shrink-0 text-center">{String(r.number).padStart(2, '0')}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold truncate">{r.title}</p>
              {overdue && <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" aria-label="Overdue" />}
            </div>
            <p className="text-xs text-muted-foreground truncate">
              {r.reference} · {r.project.name} · {r._count.versions} version{r._count.versions === 1 ? '' : 's'}
              {r.socialContent ? ` · social: ${SOCIAL_STATUS_LABELS[r.socialContent.status] ?? r.socialContent.status}` : ''}
            </p>
          </div>
          <div className="hidden md:flex items-center pl-1 shrink-0" aria-label="Crew">
            {crew.length > 0
              ? crew.slice(0, 6).map(c => <CrewAvatar key={c.id} name={c.name} title={c.name} />)
              : <span className="text-xs text-muted-foreground">No crew yet</span>}
          </div>
          <div className="hidden sm:block text-xs text-muted-foreground text-right shrink-0">
            {r.deadline && <span className={overdue ? 'text-rose-600 font-medium' : ''}>Due {fmtDate(r.deadline)}</span>}
          </div>
          <PriorityBadge priority={r.priority} />
          <StageBadge status={r.status} />
        </Link>
        {canEditRow && <EditDeliverableButton row={r} isManager={isManager} onSaved={onSaved} />}
        {canDelete && <DeleteDeliverableButton row={r} onDeleted={onSaved} />}
      </CardContent>
    </Card>
  )
}

/* ── Page ────────────────────────────────────────────────────────────── */

export default function DeliverablesPage() {
  const { me } = useMe()
  const roles = me?.roles?.length ? me.roles : (me ? [me.role] : [])
  const canDelete = roles.some(r => ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR'].includes(r))
  const isManager = canDelete
  const [rows, setRows] = useState<Row[] | null>(null)
  const [projects, setProjects] = useState<ProjectOption[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [deepStatus, clearDeepStatus] = useDeepLinkParam('status')
  const [pickedStatus, setPickedStatus] = useState('all')
  const status = deepStatus ?? pickedStatus
  const setStatus = (v: string) => {
    clearDeepStatus()
    setPickedStatus(v)
  }
  // Explicit pick > deep link (?projectId= from the planner) > all plans
  const [deepProject, clearDeepProject] = useDeepLinkParam('projectId')
  const [pickedFilter, setPickedFilter] = useState('all')
  const projectFilter = deepProject ?? pickedFilter

  const load = useCallback(() => {
    api<{ deliverables: Row[] }>('/api/video/deliverables?pageSize=100')
      .then(d => setRows(d.deliverables))
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load'))
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    api<{ projects: ProjectOption[] }>('/api/projects?serviceType=VIDEO_PRODUCTION&pageSize=100')
      .then(d => setProjects(d.projects))
      .catch(() => {})
  }, [])

  const filtered = rows?.filter(r =>
    (!search || r.title.toLowerCase().includes(search.toLowerCase()) || r.reference.toLowerCase().includes(search.toLowerCase()) || r.project.name.toLowerCase().includes(search.toLowerCase())) &&
    (status === 'all' || r.status === status) &&
    (projectFilter === 'all' || r.projectId === projectFilter)
  )

  const overdue = (r: Row) => isOverdue(r)
  const canEditRow = (r: Row) => canDelete || isManager || (!!me?.userId && [
    r.editor?.id, r.videographer?.id, r.writer?.id, r.dop?.id, r.qcReviewer?.id, r.socialManager?.id, r.photographer?.id,
  ].includes(me.userId))

  // Group by monthly plan when browsing everything
  const groups = new Map<string, { name: string; client: string; rows: Row[] }>()
  for (const r of filtered ?? []) {
    const g = groups.get(r.projectId) ?? { name: r.project.name, client: r.project.client.name, rows: [] }
    g.rows.push(r)
    groups.set(r.projectId, g)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Film className="h-6 w-6 text-primary" /> Videos</h1>
        <p className="text-muted-foreground text-sm">Every contracted video across all monthly plans — stage, crew, deadlines and social status.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-52 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search videos…" className="pl-8" aria-label="Search videos" />
        </div>
        <Select value={projectFilter} onValueChange={v => { setPickedFilter(v); clearDeepProject() }}>
          <SelectTrigger className="w-56" aria-label="Filter by monthly plan">
            <SelectValue placeholder="All plans" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All monthly plans</SelectItem>
            {projects?.map(p => (
              <SelectItem key={p.id} value={p.id}>
                {p.videoProject?.periodLabel ? `${p.videoProject.periodLabel} — ` : ''}{p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-56" aria-label="Filter by stage"><SelectValue /></SelectTrigger>
          <SelectContent className="max-h-72">
            <SelectItem value="all">All stages</SelectItem>
            {ALL_STATUSES.map(s => <SelectItem key={s} value={s}>{STAGE_LABELS[s] ?? s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {error && <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !rows && <div className="space-y-2">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-16" />)}</div>}

      {filtered && (
        filtered.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">
            <Film className="h-10 w-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium">No videos match</p>
            <p className="text-sm mt-1">Adjust the filters — videos are generated when a monthly plan is created or duplicated.</p>
          </CardContent></Card>
        ) : projectFilter !== 'all' ? (
          <div className="space-y-2">
            {filtered.map(r => (
              <VideoRow key={r.id} r={r} canEditRow={canEditRow(r)} canDelete={canDelete} isManager={isManager} onSaved={load} />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            {[...groups.entries()].map(([pid, g]) => (
              <section key={pid} aria-label={`Videos in ${g.name}`}>
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h2 className="text-sm font-semibold">{g.name}</h2>
                    <p className="text-xs text-muted-foreground">{g.client} · {g.rows.length} video{g.rows.length === 1 ? '' : 's'}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button asChild size="sm" variant="ghost"><Link href={`/app/video/planner?projectId=${pid}`}>Open in planner</Link></Button>
                  </div>
                </div>
                <div className="space-y-2">
                  {g.rows.map(r => (
                    <VideoRow key={r.id} r={r} canEditRow={canEditRow(r)} canDelete={canDelete} isManager={isManager} onSaved={load} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      )}
    </div>
  )
}
