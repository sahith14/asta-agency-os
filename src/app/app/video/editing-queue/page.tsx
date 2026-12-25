'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { api, fmtDate, fmtDateTime } from '@/lib/client'
import { StageBadge } from '@/components/pipeline-status'
import { StatusBadge, PriorityBadge } from '@/components/status-badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Scissors, AlertTriangle, Clock, Pencil, Trash2, Loader2, UserPlus, ShieldCheck } from 'lucide-react'
import { useMe } from '@/components/app-shell'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

// ── constants ───────────────────────────────────────────────────────────────
const QUEUE_STAGES = ['FOOTAGE_READY', 'EDITING_QUEUE', 'EDITING', 'EDITING_CORRECTIONS', 'INTERNAL_REVIEW']
// Staff trusted to assign editors to a video (PATCH gate: manager or lead editor)
const ASSIGNER_ROLES = [
  'OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER',
  'CLIENT_SUCCESS_MANAGER', 'PRODUCTION_COORDINATOR', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER',
  'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR',
]
// Roles that appear in the editor assignment dropdown + workload panel
const EDITOR_ROLES = [
  'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'VIDEO_EDITOR', 'ASSISTANT_VIDEO_EDITOR',
  'MOTION_GRAPHICS_ARTIST', 'COLOUR_GRADING_ARTIST', 'SOUND_DESIGNER',
]
// Manual stage moves offered in the edit dialog (server still validates)
const NEXT_STAGES: Record<string, string[]> = {
  FOOTAGE_READY: ['EDITING_QUEUE'],
  EDITING_QUEUE: ['EDITING'],
  EDITING: ['INTERNAL_REVIEW'],
  EDITING_CORRECTIONS: ['INTERNAL_REVIEW'],
  INTERNAL_REVIEW: [],
}

interface QueueItem {
  id: string; reference: string; number?: number; title: string; status: string; priority: string
  deadline: string | null; updatedAt?: string | null
  project: { id: string; name: string; reference?: string; client: { name: string } }
  editor: string | null; currentVersion: number; reviewStatus: string | null
  revisionCount: number; revisionAllowance: number; blockers: string | null; waitingSince: string | null
}

interface DeliverableDetail {
  id: string; title: string; status: string; deadline: string | null
  editor: { id: string; name: string } | null
  blockers: string | null; internalNotes: string | null
  _count: { versions: number }
}

interface TeamEmployee {
  id: string; name: string; role: string; roles?: string[]
  workload: { editing: number; writing: number; projects: number; tasks: number }
}

const SECTIONS: Array<{ key: string; label: string; stages: string[] }> = [
  { key: 'footage', label: 'Footage received', stages: ['FOOTAGE_READY', 'EDITING_QUEUE'] },
  { key: 'progress', label: 'In progress', stages: ['EDITING'] },
  { key: 'corrections', label: 'Corrections', stages: ['EDITING_CORRECTIONS'] },
  { key: 'review', label: 'In QC', stages: ['INTERNAL_REVIEW'] },
]

/* ── Assign editor (lead editors + managers) — PATCH { editorId } per video ── */
function AssignEditorMenu({ item, editors, onAssigned }: { item: QueueItem; editors: TeamEmployee[]; onAssigned: () => void }) {
  const [busy, setBusy] = useState(false)
  async function assign(editorId: string) {
    if (busy) return
    setBusy(true)
    try {
      await api(`/api/video/deliverables/${item.id}`, {
        method: 'PATCH',
        body: { editorId: editorId === 'none' ? null : editorId },
      })
      const name = editorId === 'none' ? 'Unassigned' : (editors.find(e => e.id === editorId)?.name ?? 'editor')
      toast({ title: 'Editor assignment updated', description: `${item.reference} — ${name}.` })
      onAssigned()
    } catch (e) {
      toast({ title: 'Assignment failed', description: e instanceof Error ? e.message : 'Failed', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" disabled={busy} aria-label={`Assign editor to ${item.title}`} title="Assign editor">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
          Assign editor
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="text-xs">Editing team — active workload</DropdownMenuLabel>
        {editors.length === 0 && <DropdownMenuItem disabled>No editors in the directory</DropdownMenuItem>}
        {editors.map(e => (
          <DropdownMenuItem key={e.id} onClick={() => assign(e.id)} disabled={busy}>
            <span className="flex-1 truncate">{e.name}{item.editor === e.name ? ' (current)' : ''}</span>
            <Badge variant="secondary" className="ml-2 text-[10px]">{e.workload.editing} active</Badge>
          </DropdownMenuItem>
        ))}
        {item.editor && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => assign('none')} disabled={busy} className="text-destructive">
              Unassign editor
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/* ── Edit dialog — blockers/notes + one-step stage moves (state machine) ── */
function EditQueueButton({ item, isAssigner, editors, onSaved }: {
  item: QueueItem; isAssigner: boolean; editors: TeamEmployee[]; onSaved: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`Edit queue job ${item.title}`} title="Edit job">
          <Pencil className="h-3.5 w-3.5" />Edit
        </Button>
      </DialogTrigger>
      {open && (
        <QueueEditDialog
          item={item}
          isAssigner={isAssigner}
          editors={editors}
          onClose={() => setOpen(false)}
          onSaved={onSaved}
        />
      )}
    </Dialog>
  )
}

function QueueEditDialog({ item, isAssigner, editors, onClose, onSaved }: {
  item: QueueItem; isAssigner: boolean; editors: TeamEmployee[]; onClose: () => void; onSaved: () => void
}) {
  const [detail, setDetail] = useState<DeliverableDetail | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [status, setStatus] = useState(item.status)

  useEffect(() => {
    api<{ deliverable: DeliverableDetail }>(`/api/video/deliverables/${item.id}`)
      .then(d => setDetail(d.deliverable))
      .catch(e => setErr(e instanceof Error ? e.message : 'Failed to load job'))
  }, [item.id])

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setErr(null); setBusy(true)
    const body: Record<string, unknown> = { blockers: String(fd.get('blockers') ?? '') }
    if (isAssigner) {
      const editorId = String(fd.get('editorId') ?? 'none')
      body.editorId = editorId === 'none' ? null : editorId
      body.internalNotes = String(fd.get('internalNotes') ?? '')
    }
    try {
      await api(`/api/video/deliverables/${item.id}`, { method: 'PATCH', body })
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update job')
      setBusy(false)
      return
    }
    if (status !== item.status) {
      const reason = String(fd.get('reason') ?? '').trim()
      try {
        await api(`/api/video/deliverables/${item.id}/transition`, {
          method: 'POST',
          body: { to: status, ...(reason ? { reason } : {}) },
        })
        toast({ title: 'Job updated', description: `${item.reference} — now ${status.replaceAll('_', ' ').toLowerCase()}.` })
      } catch (e3) {
        toast({ title: 'Status change not allowed', description: e3 instanceof Error ? e3.message : 'The transition was rejected — other edits were saved.', variant: 'destructive' })
      }
    } else {
      toast({ title: 'Job updated', description: `${item.reference} — ${item.title}` })
    }
    setBusy(false)
    onClose()
    onSaved()
  }

  const fetching = !detail && !err
  const stageOptions = [item.status, ...(NEXT_STAGES[item.status] ?? [])]

  return (
    <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Edit queue job</DialogTitle>
        <DialogDescription>{item.reference} · {item.project.name} ({item.project.client.name})</DialogDescription>
      </DialogHeader>
      {fetching ? (
        <div className="flex items-center justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <form onSubmit={onSave} className="space-y-4">
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <div className="space-y-1.5">
            <Label>Assigned editor</Label>
            <Select name="editorId" defaultValue={detail?.editor?.id ?? 'none'} disabled={!isAssigner}>
              <SelectTrigger aria-label="Assigned editor"><SelectValue placeholder="Unassigned" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {editors.map(e => (
                  <SelectItem key={e.id} value={e.id}>
                    <span className="flex items-center gap-2">
                      {e.name}
                      <span className="text-[10px] text-muted-foreground">{e.workload.editing} active</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!isAssigner && <p className="text-xs text-muted-foreground">Reassigning editors requires a lead editor or manager role.</p>}
          </div>
          <div className="space-y-1.5">
            <Label>Stage</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label="Stage"><SelectValue /></SelectTrigger>
              <SelectContent>
                {stageOptions.map(s => <SelectItem key={s} value={s}>{s.replaceAll('_', ' ')}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Stage changes follow the production state machine — invalid moves are rejected by the server.
              {NEXT_STAGES[item.status]?.length === 0 ? ' This job is with QC — decisions happen in the QC review workspace.' : ''}
            </p>
          </div>
          {status !== item.status && (
            <div className="space-y-1.5">
              <Label htmlFor="q-reason">Reason (optional)</Label>
              <Input id="q-reason" name="reason" maxLength={2000} placeholder="Why the stage is changing" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="q-blockers">Blockers / notes</Label>
            <Textarea id="q-blockers" name="blockers" rows={2} maxLength={2000} defaultValue={detail?.blockers ?? item.blockers ?? ''} placeholder="What is this job waiting on" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="q-notes">Internal notes</Label>
            <Textarea id="q-notes" name="internalNotes" rows={3} maxLength={4000} defaultValue={detail?.internalNotes ?? ''} disabled={!isAssigner} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
          </DialogFooter>
        </form>
      )}
    </DialogContent>
  )
}

/* ── Delete — removes the deliverable and its versions from the queue ── */
function DeleteQueueButton({ item, onDeleted }: { item: QueueItem; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function remove() {
    setBusy(true); setErr(null)
    try {
      await api(`/api/video/deliverables/${item.id}`, { method: 'DELETE' })
      toast({ title: 'Job deleted', description: `${item.reference} — ${item.title} was removed with its versions.` })
      onDeleted()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to delete'
      setErr(msg)
      toast({ title: 'Delete failed', description: msg, variant: 'destructive' })
      setBusy(false)
    }
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" aria-label={`Delete queue job ${item.title}`} title="Delete job" disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this queue job?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{item.title}&rdquo; ({item.reference}) will be removed together with its {item.currentVersion} version{item.currentVersion === 1 ? '' : 's'} and comments. Media assets stay on the project.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">Delete job</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/* ── One queue job card ── */
function JobCard({ item, isAssigner, editors, onSaved }: {
  item: QueueItem; isAssigner: boolean; editors: TeamEmployee[]; onSaved: () => void
}) {
  const overdue = item.deadline && new Date(item.deadline) < new Date() && !['DELIVERED', 'CANCELLED'].includes(item.status)
  return (
    <Card className={cn('hover:border-primary/40 transition-colors', overdue && 'border-rose-300')}>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/app/video/deliverables/${item.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {item.title}
                {item.currentVersion > 0 && <span className="text-muted-foreground font-normal"> · v{item.currentVersion}</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {item.reference} · {item.project.name} ({item.project.client.name})
              </p>
              <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 mt-0.5">
                <span className={cn('inline-flex items-center gap-1', !item.editor && 'text-amber-700 font-medium')}>
                  {!item.editor && <UserPlus className="h-3 w-3" />}Editor: {item.editor ?? 'unassigned'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {item.waitingSince
                    ? `Waiting since ${fmtDateTime(item.waitingSince)}`
                    : item.deadline ? `Deadline ${fmtDate(item.deadline)}` : 'No deadline'}
                </span>
                {item.revisionCount > 0 && <span>revision {item.revisionCount}/{item.revisionAllowance}</span>}
              </p>
              {item.blockers && (
                <p className="text-xs text-rose-700 flex items-center gap-1 mt-0.5">
                  <AlertTriangle className="h-3 w-3" />{item.blockers}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {item.reviewStatus && <StatusBadge status={item.reviewStatus} />}
              <PriorityBadge priority={item.priority} />
              <StageBadge status={item.status} />
            </div>
          </Link>
          <div className="flex items-center gap-2">
            {isAssigner && item.status !== 'INTERNAL_REVIEW' && <AssignEditorMenu item={item} editors={editors} onAssigned={onSaved} />}
            {isAssigner && <EditQueueButton item={item} isAssigner={isAssigner} editors={editors} onSaved={onSaved} />}
            {isAssigner && <DeleteQueueButton item={item} onDeleted={onSaved} />}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function EmptySection({ stages }: { stages: string[] }) {
  return (
    <Card>
      <CardContent className="py-10 text-center text-muted-foreground">
        <Scissors className="h-9 w-9 mx-auto mb-3 opacity-30" />
        <p className="font-medium text-sm">Nothing here</p>
        <p className="text-xs mt-1">No jobs {stages.length === 1 ? `in ${stages[0].replaceAll('_', ' ').toLowerCase()}` : 'waiting to be started'}.</p>
      </CardContent>
    </Card>
  )
}

/* ── the page ── */
export default function EditingQueuePage() {
  const { me } = useMe()
  const roles = me ? (me.roles ?? [me.role]) : []
  const isAssigner = roles.some(r => ASSIGNER_ROLES.includes(r))

  const [items, setItems] = useState<QueueItem[] | null>(null)
  const [editors, setEditors] = useState<TeamEmployee[]>([])
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState('footage')

  const load = useCallback(() => {
    api<{ queue: QueueItem[] }>('/api/video/editing-queue')
      .then(d => setItems(d.queue))
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load the editing queue'))
  }, [])
  useEffect(() => { load() }, [load])

  const loadTeam = useCallback(() => {
    api<{ employees: TeamEmployee[] }>('/api/team?pageSize=100')
      .then(d => setEditors(
        d.employees
          .filter(e => (e.roles ?? [e.role]).some(r => EDITOR_ROLES.includes(r)))
          .sort((a, b) => b.workload.editing - a.workload.editing),
      ))
      .catch(() => {})
  }, [])
  useEffect(() => { loadTeam() }, [loadTeam])

  const refreshAll = useCallback(() => {
    load()
    loadTeam()
  }, [load, loadTeam])

  const bySection = (key: string) => {
    const stages = SECTIONS.find(s => s.key === key)?.stages ?? []
    return (items ?? []).filter(i => stages.includes(i.status))
  }
  const footage = bySection('footage')
  const unassignedFootage = footage.filter(i => !i.editor).length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Scissors className="h-6 w-6 text-primary" /> Editing queue</h1>
          <p className="text-muted-foreground text-sm">
            The post-production floor — footage received, edits in progress, corrections and jobs awaiting QC.
            {!isAssigner && me ? ' Editors see their own assignments.' : ''}
          </p>
        </div>
        {isAssigner && (
          <Link href="/app/video/qc">
            <Button variant="outline" size="sm"><ShieldCheck className="h-4 w-4 mr-2" />Open QC review</Button>
          </Link>
        )}
      </div>

      {isAssigner && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Editing team workload</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {editors.length === 0 ? (
              <p className="text-sm text-muted-foreground">No editors in the directory yet.</p>
            ) : editors.map(e => (
              <span key={e.id} className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm">
                {e.name}
                <Badge variant={e.workload.editing > 2 ? 'destructive' : 'secondary'} className="text-[10px]">
                  {e.workload.editing} active
                </Badge>
              </span>
            ))}
          </CardContent>
        </Card>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Failed to load</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!error && !items && (
        <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      )}

      {items && (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex flex-wrap h-auto gap-1">
            <TabsTrigger value="footage">
              Footage received
              <Badge variant="secondary" className="ml-1.5">{footage.length}</Badge>
              {unassignedFootage > 0 && <Badge variant="destructive" className="ml-1">{unassignedFootage} unassigned</Badge>}
            </TabsTrigger>
            <TabsTrigger value="progress">
              In progress
              <Badge variant="secondary" className="ml-1.5">{bySection('progress').length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="corrections">
              Corrections
              <Badge variant="secondary" className="ml-1.5">{bySection('corrections').length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="review">
              In QC
              <Badge variant="secondary" className="ml-1.5">{bySection('review').length}</Badge>
            </TabsTrigger>
          </TabsList>

          {SECTIONS.map(section => {
            const list = bySection(section.key)
            return (
              <TabsContent key={section.key} value={section.key} className="space-y-2 mt-0 pt-4">
                {list.length === 0 ? (
                  <EmptySection stages={section.stages} />
                ) : list.map(i => (
                  <JobCard key={i.id} item={i} isAssigner={isAssigner} editors={editors} onSaved={refreshAll} />
                ))}
              </TabsContent>
            )
          })}
        </Tabs>
      )}
    </div>
  )
}
