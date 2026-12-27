'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { api, fmtDate } from '@/lib/client'
import { StageBadge, STAGE_LABELS } from '@/components/pipeline-status'
import { useMe } from '@/components/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { PenLine, Loader2, AlertTriangle, FileText, CheckCircle2, ClipboardList, UserPlus } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

/**
 * Monthly Content Planner — the content-manager cockpit for one monthly plan.
 * Pick a plan, see all N contracted videos at a glance (stage, brief/script
 * readiness, crew, deadlines) and drive the script stage: assign the writer,
 * submit for content review, approve or bounce the script back.
 */

interface ProjectRow {
  id: string; reference: string; name: string; status: string
  client: { name: string }; manager: { id: string; name: string } | null
  videoProject: {
    agreedVideoCount: number; packageNameSnapshot: string | null; periodLabel: string | null
    periodStart: string | null; revisionAllowance: number
    contentManagerId: string | null; leadDopId: string | null; leadEditorId: string | null; socialManagerId: string | null
  } | null
  _count: { deliverables: number }
}

interface Employee {
  id: string; name: string; role: string; roles: string[]; department: string | null
}

interface Row {
  id: string; reference: string; number: number; title: string; status: string; deadline: string | null
  projectId: string; videoProjectId: string
  writerId: string | null; editorId: string | null; dopId: string | null
  photographerId: string | null; videographerId: string | null; qcReviewerId: string | null; socialManagerId: string | null
  project: { id: string; name: string; reference: string; client: { name: string } }
  videographer: { id: string; name: string } | null
  editor: { id: string; name: string } | null
  writer: { id: string; name: string } | null
  dop: { id: string; name: string } | null
  photographer: { id: string; name: string } | null
  qcReviewer: { id: string; name: string } | null
  socialManager: { id: string; name: string } | null
  socialContent: { status: string; suggestedPostDate: string | null; publishedUrl: string | null } | null
  briefVersions: Array<{ versionNumber: number; approvalStatus: string; content: string }> | null
  _count: { versions: number; comments: number }
}

// Client-side mirrors of the server state-machine role rules (lib/pipeline.ts
// is server-only): who may press which script-stage button on a planner card.
const MANAGER_ROLES = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR']
const CONTENT_APPROVERS = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'CONTENT_MANAGER', 'CREATIVE_DIRECTOR']
const ASSIGNER_ROLES = [...MANAGER_ROLES, 'LEAD_VIDEO_EDITOR']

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

function isOverdue(r: { deadline: string | null; status: string }): boolean {
  return !!r.deadline && new Date(r.deadline) < new Date() && !DEADLINE_EXEMPT.includes(r.status)
}

function initials(name: string): string {
  return name.split(/\s+/).map(p => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || '?'
}

function CrewChip({ name, role }: { name: string; role: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/50 pl-0.5 pr-2 py-0.5 text-xs" title={`${name} — ${role}`}>
      <Avatar className="h-5 w-5">
        <AvatarFallback className="text-[9px] font-semibold bg-primary text-primary-foreground">{initials(name)}</AvatarFallback>
      </Avatar>
      <span className="truncate max-w-28">{name}</span>
    </span>
  )
}

/* ── Script-stage transitions ─────────────────────────────────────────── */

function TransitionButtons({ row, roles, isCrewOrManager, onDone }: { row: Row; roles: string[]; isCrewOrManager: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reason, setReason] = useState('')

  async function transition(to: string, reason?: string): Promise<boolean> {
    setBusy(true)
    try {
      await api(`/api/video/deliverables/${row.id}/transition`, { method: 'POST', body: { to, ...(reason ? { reason } : {}) } })
      toast({ title: `Video ${String(row.number).padStart(2, '0')} moved`, description: `Stage is now ${STAGE_LABELS[to] ?? to}.` })
      onDone()
      return true
    } catch (e) {
      toast({ title: 'Transition rejected', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' })
      return false
    } finally {
      setBusy(false)
    }
  }

  if (!isCrewOrManager) return null
  const isApprover = roles.some(r => CONTENT_APPROVERS.includes(r))

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
      {row.status === 'WRITING' && (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => transition('CONTENT_REVIEW')}>
          {busy ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <ClipboardList className="h-3.5 w-3.5 mr-1" />}Submit for review
        </Button>
      )}
      {row.status === 'CONTENT_REVIEW' && isApprover && (
        <>
          <Button size="sm" disabled={busy} onClick={() => transition('CONTENT_APPROVED')}>
            {busy ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5 mr-1" />}Approve script
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => { setReason(''); setRejectOpen(true) }}>
            Request changes
          </Button>
        </>
      )}
      {row.status === 'IDEA' && (
        <p className="text-xs text-muted-foreground">Start writing from the video workspace.</p>
      )}

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request changes — Video {String(row.number).padStart(2, '0')}</DialogTitle>
            <DialogDescription>The script is bounced back to the writer. Tell them what to fix — the reason lands in their notifications.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reject-reason">Feedback to the writer *</Label>
            <Textarea id="reject-reason" rows={3} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} placeholder="What must change in the script…" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button disabled={busy || !reason.trim()} onClick={async () => { if (await transition('WRITING', reason.trim())) setRejectOpen(false) }}>
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Send back to writing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ── One video card ───────────────────────────────────────────────────── */

function VideoCard({ row, employees, userId, roles, onDone }: { row: Row; employees: Employee[]; userId: string | undefined; roles: string[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const canAssign = roles.some(r => ASSIGNER_ROLES.includes(r))
  const isCrewOrManager = canAssign || [row.writerId, row.editorId, row.dopId, row.photographerId, row.videographerId, row.qcReviewerId, row.socialManagerId].some(id => !!id && id === userId)

  const latest = row.briefVersions?.[0] ?? null
  let hasScript = false
  if (latest) {
    try {
      const content = JSON.parse(latest.content) as { script?: string }
      hasScript = !!content.script?.trim()
    } catch { /* malformed stored JSON — treat as no script */ }
  }

  async function assignWriter(writerId: string | null) {
    setBusy(true)
    try {
      await api(`/api/video/deliverables/${row.id}`, { method: 'PATCH', body: { writerId } })
      toast({ title: 'Writer assigned', description: `Video ${String(row.number).padStart(2, '0')} — ${writerId ? employees.find(e => e.id === writerId)?.name ?? 'writer' : 'writer cleared'}.` })
      onDone()
    } catch (e) {
      toast({ title: 'Assignment failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const overdue = isOverdue(row)

  return (
    <Card className={`h-full flex flex-col hover:border-primary/40 transition-colors ${overdue ? 'border-rose-300' : ''}`}>
      <CardContent className="pt-5 flex flex-col gap-3 flex-1">
        <Link href={`/app/video/deliverables/${row.id}`} className="block group">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-2xl font-bold tracking-tight text-primary/90 leading-none">{String(row.number).padStart(2, '0')}</span>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Video {String(row.number).padStart(2, '0')}</p>
                <p className="font-semibold truncate group-hover:underline underline-offset-2">{row.title}</p>
              </div>
            </div>
            <StageBadge status={row.status} />
          </div>

          <div className="mt-3 flex items-center gap-1.5 text-xs">
            {hasScript ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/15 text-emerald-300 px-2 py-0.5 font-medium">
                <FileText className="h-3 w-3" />Script ready
              </span>
            ) : latest ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#292929] bg-[#181818] text-[#A3A3A3] px-2 py-0.5">
                <FileText className="h-3 w-3" />Brief v{latest.versionNumber} — no script yet
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#333333] text-[#737373] px-2 py-0.5">
                <FileText className="h-3 w-3" />No brief yet
              </span>
            )}
            {latest?.approvalStatus === 'INTERNAL_APPROVED' && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/15 text-emerald-300 px-2 py-0.5">Approved brief</span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {row.writer && <CrewChip name={row.writer.name} role="Writer" />}
            {row.editor && <CrewChip name={row.editor.name} role="Editor" />}
            {!row.writer && !row.editor && <span className="text-xs text-muted-foreground">No writer or editor assigned</span>}
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>{row._count.versions} version{row._count.versions === 1 ? '' : 's'} · {row._count.comments} note{row._count.comments === 1 ? '' : 's'}</span>
            {row.deadline && (
              <span className={overdue ? 'text-rose-400 font-semibold inline-flex items-center gap-1' : ''}>
                {overdue && <AlertTriangle className="h-3.5 w-3.5" aria-label="Overdue" />}Due {fmtDate(row.deadline)}
              </span>
            )}
          </div>
        </Link>

        {/* Content-manager card actions */}
        {canAssign && (
          <div className="flex items-center gap-2 border-t pt-3">
            <UserPlus className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
            <Select value={row.writerId ?? 'none'} onValueChange={v => assignWriter(v === 'none' ? null : v)} disabled={busy}>
              <SelectTrigger className="h-8 text-xs" aria-label={`Assign writer for video ${row.number}`}>
                <SelectValue placeholder="Assign writer" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No writer</SelectItem>
                {employees.map(e => (
                  <SelectItem key={e.id} value={e.id}>{e.name} · {e.role.replaceAll('_', ' ').toLowerCase()}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <TransitionButtons row={row} roles={roles} isCrewOrManager={isCrewOrManager} onDone={onDone} />
      </CardContent>
    </Card>
  )
}

/* ── Page ──────────────────────────────────────────────────────────────── */

export default function PlannerPage() {
  const { me } = useMe()
  const roles = me?.roles && me.roles.length ? me.roles : (me ? [me.role] : [])
  const [projects, setProjects] = useState<ProjectRow[] | null>(null)
  const [employees, setEmployees] = useState<Employee[]>([])
  // Explicit pick > deep link (?projectId=) > first plan in the directory
  const [deepProject, clearDeepProject] = useDeepLinkParam('projectId')
  const [pickedId, setPickedId] = useState<string | null>(null)
  const projectId = pickedId ?? deepProject ?? projects?.[0]?.id ?? null
  // Rows are keyed by the plan they belong to — switching plans shows the
  // skeleton until that plan's videos arrive.
  const [rowsState, setRowsState] = useState<{ pid: string; rows: Row[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rowsError, setRowsError] = useState<string | null>(null)

  // Load the plan directory + team directory once
  useEffect(() => {
    api<{ projects: ProjectRow[] }>('/api/projects?serviceType=VIDEO_PRODUCTION&pageSize=100')
      .then(d => setProjects(d.projects))
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load plans'))
    api<{ employees: Employee[] }>('/api/team?pageSize=100').then(d => setEmployees(d.employees)).catch(() => {})
  }, [])

  const loadRows = useCallback((pid: string) => {
    api<{ deliverables: Row[] }>(`/api/video/deliverables?projectId=${pid}&pageSize=100`)
      .then(d => { setRowsState({ pid, rows: d.deliverables }); setRowsError(null) })
      .catch(e => setRowsError(e instanceof Error ? e.message : 'Failed to load videos'))
  }, [])
  useEffect(() => { if (projectId) loadRows(projectId) }, [projectId, loadRows])

  const rows = rowsState && rowsState.pid === projectId ? rowsState.rows : null

  const project = projects?.find(p => p.id === projectId) ?? null
  const vp = project?.videoProject ?? null
  const nameOf = (id: string | null | undefined) => (id ? employees.find(e => e.id === id)?.name ?? '—' : '—')

  const stageBuckets = new Map<string, number>()
  for (const r of rows ?? []) stageBuckets.set(r.status, (stageBuckets.get(r.status) ?? 0) + 1)
  const bucketSummary = [...stageBuckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([s, n]) => `${n} ${STAGE_LABELS[s] ?? s}`)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><PenLine className="h-6 w-6 text-primary" /> Content Planner</h1>
          <p className="text-muted-foreground text-sm">One monthly plan at a glance — briefs, scripts, crew and deadlines for every contracted video.</p>
        </div>
        <div className="w-full sm:w-80">
          <Label htmlFor="plan-select" className="sr-only">Monthly plan</Label>
          <Select value={projectId ?? undefined} onValueChange={v => { setPickedId(v); clearDeepProject() }}>
            <SelectTrigger id="plan-select" aria-label="Select monthly plan">
              <SelectValue placeholder={projects?.length ? 'Select a monthly plan' : 'No plans yet'} />
            </SelectTrigger>
            <SelectContent>
              {projects?.map(p => (
                <SelectItem key={p.id} value={p.id}>
                  {p.videoProject?.periodLabel ? `${p.videoProject.periodLabel} — ` : ''}{p.name} · {p.client.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {error && <Alert variant="destructive"><AlertTitle>Failed to load plans</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !projects && <Skeleton className="h-40" />}

      {projects && projects.length === 0 && (
        <Card><CardContent className="py-12 text-center text-muted-foreground">
          <PenLine className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No monthly plans yet</p>
          <p className="text-sm mt-1">Create a video project (monthly plan) first — the planner shows its contracted videos.</p>
          <Button className="mt-4" asChild variant="outline"><Link href="/app/video/projects">Go to monthly plans</Link></Button>
        </CardContent></Card>
      )}

      {project && (
        <Card>
          <CardContent className="pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Plan</p>
                <p className="text-lg font-semibold">{project.name}</p>
                <p className="text-sm text-muted-foreground">
                  {project.client.name}
                  {vp?.periodLabel ? <> · <span className="font-medium text-foreground">{vp.periodLabel}</span></> : null}
                  {' · '}{vp?.agreedVideoCount ?? '—'} contracted video{(vp?.agreedVideoCount ?? 0) === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 text-xs text-muted-foreground">
                <span className="text-[11px] uppercase tracking-wider">Monthly team</span>
                <span>Project manager: <span className="text-foreground font-medium">{project.manager?.name ?? '—'}</span></span>
                <span>Content manager: <span className="text-foreground font-medium">{nameOf(vp?.contentManagerId)}</span></span>
                <span>Lead DOP: <span className="text-foreground font-medium">{nameOf(vp?.leadDopId)}</span></span>
                <span>Lead editor: <span className="text-foreground font-medium">{nameOf(vp?.leadEditorId)}</span></span>
                <span>Social manager: <span className="text-foreground font-medium">{nameOf(vp?.socialManagerId)}</span></span>
              </div>
            </div>
            {rows && rows.length > 0 && bucketSummary.length > 0 && (
              <p className="mt-4 pt-4 border-t text-xs text-muted-foreground">{bucketSummary.join(' · ')}</p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline"><Link href={`/app/video/deliverables?projectId=${project.id}`}>All videos</Link></Button>
              <Button asChild size="sm" variant="outline"><Link href={`/app/projects/${project.id}`}>Project page</Link></Button>
            </div>
          </CardContent>
        </Card>
      )}

      {projectId && rowsError && <Alert variant="destructive"><AlertTitle>Failed to load videos</AlertTitle><AlertDescription>{rowsError}</AlertDescription></Alert>}
      {projectId && !rowsError && !rows && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {[...Array(8)].map((_, i) => <Skeleton key={i} className="h-52" />)}
        </div>
      )}

      {rows && (
        rows.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">
            <p className="font-medium">No videos in this plan yet</p>
            <p className="text-sm mt-1">Deliverables are generated when the monthly plan is created or duplicated.</p>
          </CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {rows.map(r => (
              <VideoCard key={r.id} row={r} employees={employees} userId={me?.userId} roles={roles} onDone={() => projectId && loadRows(projectId)} />
            ))}
          </div>
        )
      )}
    </div>
  )
}
