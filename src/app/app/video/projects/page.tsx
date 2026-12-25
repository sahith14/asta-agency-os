'use client'

import { useCallback, useEffect, useState, FormEvent } from 'react'
import Link from 'next/link'
import { api } from '@/lib/client'
import { currencySymbol } from '@/lib/currency'
import { anyRoleCan } from '@/lib/rbac-shared'
import { STAGE_LABELS } from '@/components/pipeline-status'
import { StatusBadge } from '@/components/status-badge'
import { useMe } from '@/components/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Progress } from '@/components/ui/progress'
import { Film, Plus, Search, Loader2, Pencil, Trash2, CalendarClock, PenLine, ListVideo } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

/**
 * Monthly plans — one Project + VideoProject row per month: the plan team,
 * the package snapshot and live stage progress of its contracted videos.
 * Create a new month, or duplicate the current one into the next month.
 */

interface ProjectRow {
  id: string; reference: string; name: string; status: string; priority: string
  client: { name: string }; manager: { id: string; name: string } | null
  targetDate: string | null; agreedPrice: number | null
  videoProject: {
    agreedVideoCount: number; packageNameSnapshot: string | null; periodLabel: string | null; periodStart: string | null
    revisionAllowance: number
    contentManagerId: string | null; leadDopId: string | null; leadEditorId: string | null; socialManagerId: string | null
  } | null
  _count: { deliverables: number; shoots: number; tasks: number }
}

interface EditableProject {
  id: string; name: string; status: string; priority: string
  clientId: string; managerId: string | null
  startDate: string | null; targetDate: string | null
  budget: number | null; agreedPrice: number | null; notes: string | null
  client: { id: string; name: string }
}

interface Employee { id: string; name: string; role: string; roles: string[] }

interface Pkg { id: string; name: string; videoCount: number; revisionRounds: number; price: number | null }

const CATEGORIES = ['Restaurant', 'Cafe / Coffee Shop', 'Food and Beverage', 'Real Estate / Property', 'Retail', 'Hospitality', 'Corporate', 'Events', 'Personal Brand', 'Automotive', 'Healthcare / Professional Services', 'Other']
const PROJECT_STATUSES = ['DISCOVERY', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', 'ON_HOLD', 'CANCELLED']

function day(v: string | null): string {
  return v ? new Date(v).toISOString().slice(0, 10) : ''
}

function monthLabelOf(d: Date): string {
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/* ── Delete ────────────────────────────────────────────────────────────── */
function DeleteProjectButton({ project, onDeleted }: { project: ProjectRow; onDeleted: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function remove() {
    setBusy(true); setErr(null)
    try {
      await api(`/api/projects/${project.id}`, { method: 'DELETE' })
      toast({ title: 'Plan deleted', description: `${project.name} (${project.reference}) was removed.` })
      setOpen(false)
      onDeleted()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to delete plan')
    } finally {
      setBusy(false)
    }
  }
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" aria-label={`Delete plan ${project.name}`} title="Delete plan">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this monthly plan?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{project.name}&rdquo; ({project.reference}) will be permanently deleted together with its videos, briefs, versions, comments, shoots, media records and expenses. Invoices, meetings and support tickets are kept but detached. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={e => { e.preventDefault(); remove() }} className="bg-destructive text-white hover:bg-destructive/90">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Delete plan'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/* ── Duplicate to next month ──────────────────────────────────────────── */
function DuplicateNextMonthButton({ project, onDone }: { project: ProjectRow; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function duplicate() {
    setBusy(true); setErr(null)
    try {
      const res = await api<{ project: { id: string; name: string }; periodLabel: string }>(`/api/video/projects/${project.id}/duplicate-next-month`, { method: 'POST' })
      toast({ title: 'Next month created', description: `${res.project.name} (${res.periodLabel}) with the same team and ${project.videoProject?.agreedVideoCount ?? 0} fresh videos.` })
      onDone()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to duplicate plan')
    } finally {
      setBusy(false)
    }
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="outline" title="Duplicate to next month">
          <CalendarClock className="h-3.5 w-3.5" />Next month
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Duplicate this plan to next month?</AlertDialogTitle>
          <AlertDialogDescription>
            Creates a brand-new monthly plan for the following month{project.videoProject?.periodLabel ? ` (after ${project.videoProject.periodLabel})` : ''} — same client, package snapshot and team, with {project.videoProject?.agreedVideoCount ?? 0} fresh videos at the idea stage. Progress, briefs and versions stay in the current month.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={e => { e.preventDefault(); duplicate() }}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create next month'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/* ── Edit — core project fields (same shape as before) ────────────────── */
function ProjectEditDialog({ project, onSaved, onClose, isFounder }: { project: EditableProject; onSaved: () => void; onClose: () => void; isFounder: boolean }) {
  const [open, setOpen] = useState(true)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([])
  const [managers, setManagers] = useState<Employee[]>([])

  useEffect(() => {
    api<{ clients: Array<{ id: string; name: string }> }>('/api/clients?pageSize=100').then(d => setClients(d.clients)).catch(() => {})
    api<{ employees: Employee[] }>('/api/team?pageSize=100').then(d => setManagers(d.employees)).catch(() => {})
  }, [])

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setErr(null); setSaving(true)
    try {
      const startDate = String(fd.get('startDate') ?? '')
      const targetDate = String(fd.get('targetDate') ?? '')
      const budget = String(fd.get('budget') ?? '')
      const agreedPrice = String(fd.get('agreedPrice') ?? '')
      const managerId = String(fd.get('managerId') ?? 'none')
      await api(`/api/projects/${project.id}`, { method: 'PATCH', body: {
        name: String(fd.get('name') ?? ''),
        clientId: String(fd.get('clientId') ?? project.clientId),
        status: String(fd.get('status') ?? project.status),
        priority: String(fd.get('priority') ?? project.priority),
        managerId: managerId === 'none' ? null : managerId,
        startDate: startDate ? new Date(startDate + 'T09:00:00').toISOString() : null,
        targetDate: targetDate ? new Date(targetDate + 'T09:00:00').toISOString() : null,
        budget: budget ? parseFloat(budget) : null,
        agreedPrice: agreedPrice ? parseFloat(agreedPrice) : null,
        notes: String(fd.get('notes') ?? ''),
      } })
      toast({ title: 'Plan updated', description: String(fd.get('name') ?? project.name) })
      setOpen(false)
      onSaved()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update plan')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={o => { setOpen(o); if (!o) onClose() }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit monthly plan</DialogTitle>
          <DialogDescription>{project.name} — client, dates and budget can all be corrected here.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSave} className="space-y-4">
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <div className="space-y-1.5">
            <Label htmlFor="ep-name">Plan name</Label>
            <Input id="ep-name" name="name" required maxLength={160} defaultValue={project.name} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Client</Label>
              <Select name="clientId" defaultValue={project.clientId} required>
                <SelectTrigger aria-label="Client"><SelectValue placeholder="Select client" /></SelectTrigger>
                <SelectContent>
                  {clients.some(c => c.id === project.clientId)
                    ? clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)
                    : <SelectItem value={project.clientId}>{project.client?.name ?? 'Current client'}</SelectItem>}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Project manager</Label>
              <Select name="managerId" defaultValue={project.managerId ?? 'none'}>
                <SelectTrigger aria-label="Project manager"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {managers.filter(m => ['OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER'].includes(m.role)).map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select name="status" defaultValue={project.status}>
                <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
                <SelectContent>{PROJECT_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replaceAll('_', ' ')}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select name="priority" defaultValue={project.priority}>
                <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
                <SelectContent>{['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="ep-start">Start date</Label><Input id="ep-start" name="startDate" type="date" defaultValue={day(project.startDate)} /></div>
            <div className="space-y-1.5"><Label htmlFor="ep-target">Delivery deadline</Label><Input id="ep-target" name="targetDate" type="date" defaultValue={day(project.targetDate)} /></div>
          </div>
          {isFounder && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="ep-budget">Budget ({currencySymbol()})</Label><Input id="ep-budget" name="budget" type="number" min={0} step="0.01" defaultValue={project.budget ?? ''} /></div>
            <div className="space-y-1.5"><Label htmlFor="ep-price">Agreed price ({currencySymbol()})</Label><Input id="ep-price" name="agreedPrice" type="number" min={0} step="0.01" defaultValue={project.agreedPrice ?? ''} /></div>
          </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="ep-notes">Notes</Label>
            <Textarea id="ep-notes" name="notes" rows={3} maxLength={4000} defaultValue={project.notes ?? ''} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => { setOpen(false); onClose() }}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ── Create monthly plan dialog ────────────────────────────────────────── */
function nextMonthFirst(): Date {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
}

function CreatePlanDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: () => void }) {
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([])
  const [packages, setPackages] = useState<Pkg[]>([])
  const [team, setTeam] = useState<Employee[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [clientId, setClientId] = useState('')
  const [packageId, setPackageId] = useState('none')
  const [agreedCount, setAgreedCount] = useState('')
  const [category, setCategory] = useState('Restaurant')
  const [objective, setObjective] = useState('')
  const [periodStart, setPeriodStart] = useState(day(nextMonthFirst().toISOString()))
  const [periodLabel, setPeriodLabel] = useState(monthLabelOf(nextMonthFirst()))
  const [managerId, setManagerId] = useState('none')
  const [contentManagerId, setContentManagerId] = useState('none')
  const [leadDopId, setLeadDopId] = useState('none')
  const [leadEditorId, setLeadEditorId] = useState('none')
  const [socialManagerId, setSocialManagerId] = useState('none')

  useEffect(() => {
    if (!open) return
    api<{ clients: Array<{ id: string; name: string }> }>('/api/clients?pageSize=100').then(d => setClients(d.clients)).catch(() => {})
    api<{ packages: Pkg[] }>('/api/video/packages').then(d => setPackages(d.packages)).catch(() => {})
    api<{ employees: Employee[] }>('/api/team?pageSize=100').then(d => setTeam(d.employees)).catch(() => {})
  }, [open])

  // periodStart drives the period label (editable if the user wants something custom)
  function onPeriodStart(v: string) {
    setPeriodStart(v)
    if (v) {
      const d = new Date(v + 'T00:00:00Z')
      if (!Number.isNaN(d.getTime())) setPeriodLabel(monthLabelOf(d))
    }
  }

  function teamOptions(groups: string[]): Employee[] {
    return [...team].sort((a, b) => {
      const ra = a.roles.some(r => groups.includes(r)) ? 0 : 1
      const rb = b.roles.some(r => groups.includes(r)) ? 0 : 1
      return ra - rb || a.name.localeCompare(b.name)
    })
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    setFormError(null); setSubmitting(true)
    try {
      const pkg = packages.find(p => p.id === packageId)
      const count = agreedCount ? parseInt(agreedCount) : pkg?.videoCount ?? 1
      const startIso = periodStart ? new Date(periodStart + 'T00:00:00Z').toISOString() : undefined
      await api('/api/projects', { method: 'POST', body: {
        name, serviceType: 'VIDEO_PRODUCTION', clientId,
        managerId: managerId === 'none' ? undefined : managerId,
        priority: 'MEDIUM',
        startDate: startIso,
        video: {
          businessCategory: category,
          campaignObjective: objective || undefined,
          packageId: packageId === 'none' ? undefined : packageId,
          agreedVideoCount: count,
          revisionAllowance: pkg?.revisionRounds ?? 1,
          createDeliverables: true,
          periodLabel: periodLabel || undefined,
          periodStart: startIso,
          contentManagerId: contentManagerId === 'none' ? undefined : contentManagerId,
          leadDopId: leadDopId === 'none' ? undefined : leadDopId,
          leadEditorId: leadEditorId === 'none' ? undefined : leadEditorId,
          socialManagerId: socialManagerId === 'none' ? undefined : socialManagerId,
        },
      } })
      toast({ title: 'Monthly plan created', description: `${name} — ${count} numbered videos generated at the idea stage.` })
      setCreateDefaults()
      onOpenChange(false)
      onCreated()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create plan')
    } finally {
      setSubmitting(false)
    }
  }

  function setCreateDefaults() {
    setName(''); setClientId(''); setPackageId('none'); setAgreedCount('')
    setObjective(''); setManagerId('none'); setContentManagerId('none')
    setLeadDopId('none'); setLeadEditorId('none'); setSocialManagerId('none')
    const next = nextMonthFirst()
    setPeriodStart(day(next.toISOString()))
    setPeriodLabel(monthLabelOf(next))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create monthly plan</DialogTitle>
          <DialogDescription>A monthly video package for one client — the package snapshot is recorded at creation and numbered videos enter the pipeline at the idea stage.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onCreate} className="space-y-4">
          {formError && <Alert variant="destructive"><AlertDescription>{formError}</AlertDescription></Alert>}
          <div className="space-y-1.5">
            <Label htmlFor="vp-name">Plan name</Label>
            <Input id="vp-name" required maxLength={160} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Anchor January Reels" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Client</Label>
              <Select value={clientId || undefined} onValueChange={setClientId} required>
                <SelectTrigger aria-label="Client"><SelectValue placeholder="Select client" /></SelectTrigger>
                <SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Business category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger aria-label="Business category"><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Package (optional)</Label>
              <Select value={packageId} onValueChange={v => {
                setPackageId(v)
                const pkg = packages.find(p => p.id === v)
                if (pkg) setAgreedCount(String(pkg.videoCount))
              }}>
                <SelectTrigger aria-label="Package"><SelectValue placeholder="Custom scope" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Custom scope</SelectItem>
                  {packages.map(p => <SelectItem key={p.id} value={p.id}>{p.name} ({p.videoCount} videos)</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vp-count">Agreed video quantity</Label>
              <Input id="vp-count" type="number" min={1} max={500} required value={agreedCount} onChange={e => setAgreedCount(e.target.value)} placeholder="Confirm quantity" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="vp-period-start">Period starts</Label>
              <Input id="vp-period-start" type="date" value={periodStart} onChange={e => onPeriodStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vp-period-label">Period label</Label>
              <Input id="vp-period-label" maxLength={80} value={periodLabel} onChange={e => setPeriodLabel(e.target.value)} placeholder="e.g. January 2027" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Project manager</Label>
              <Select value={managerId} onValueChange={setManagerId}>
                <SelectTrigger aria-label="Project manager"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {teamOptions(['OWNER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR', 'PROJECT_MANAGER', 'ACCOUNT_MANAGER']).map(m => <SelectItem key={m.id} value={m.id}>{m.name} · {m.role.replaceAll('_', ' ').toLowerCase()}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Content manager</Label>
              <Select value={contentManagerId} onValueChange={setContentManagerId}>
                <SelectTrigger aria-label="Content manager"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="none">Unassigned</SelectItem>
                  {teamOptions(['CONTENT_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_STRATEGIST']).map(m => <SelectItem key={m.id} value={m.id}>{m.name} · {m.role.replaceAll('_', ' ').toLowerCase()}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Lead DOP</Label>
              <Select value={leadDopId} onValueChange={setLeadDopId}>
                <SelectTrigger aria-label="Lead DOP"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {teamOptions(['DOP']).map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Lead editor</Label>
              <Select value={leadEditorId} onValueChange={setLeadEditorId}>
                <SelectTrigger aria-label="Lead editor"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {teamOptions(['LEAD_VIDEO_EDITOR', 'POST_SUPERVISOR']).map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Social manager</Label>
            <Select value={socialManagerId} onValueChange={setSocialManagerId}>
              <SelectTrigger aria-label="Social manager"><SelectValue placeholder="Unassigned" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {teamOptions(['SOCIAL_MEDIA_MANAGER', 'SOCIAL_MEDIA_EXECUTIVE', 'COMMUNITY_MANAGER']).map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vp-objective">Campaign objective</Label>
            <Textarea id="vp-objective" rows={2} maxLength={2000} value={objective} onChange={e => setObjective(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !clientId || !agreedCount || !name.trim()}>
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Create monthly plan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ── Page ──────────────────────────────────────────────────────────────── */

export default function VideoProjectsPage() {
  const { me } = useMe()
  const canManageProjects = me ? anyRoleCan(me.roles && me.roles.length ? me.roles : [me.role], 'projects.manage') : false
  const isFounder = me ? (me.roles ?? [me.role]).some(r => r === 'OWNER' || r === 'AGENCY_ADMIN') : false
  const [projects, setProjects] = useState<ProjectRow[] | null>(null)
  const [team, setTeam] = useState<Employee[]>([])
  const [stageRows, setStageRows] = useState<Array<{ projectId: string; status: string }> | null>(null)
  const [search, setSearch] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editing, setEditing] = useState<EditableProject | null>(null)

  const load = useCallback(() => {
    api<{ projects: ProjectRow[] }>('/api/projects?serviceType=VIDEO_PRODUCTION&pageSize=100').then(d => setProjects(d.projects)).catch(e => setError(e instanceof Error ? e.message : 'Failed to load plans'))
    api<{ deliverables: Array<{ projectId: string; status: string }> }>('/api/video/deliverables?pageSize=100').then(d => setStageRows(d.deliverables)).catch(() => {})
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    api<{ employees: Employee[] }>('/api/team?pageSize=100').then(d => setTeam(d.employees)).catch(() => {})
  }, [])

  // ?clientId=... deep links (e.g. a converted enquiry): open the create dialog
  useEffect(() => {
    const url = new URL(window.location.href)
    const preselect = url.searchParams.get('clientId')
    if (!preselect) return
    url.searchParams.delete('clientId')
    const qs = url.searchParams.toString()
    window.history.replaceState({}, '', url.pathname + (qs ? `?${qs}` : ''))
    if (canManageProjects) setCreateOpen(true)
  }, [canManageProjects])

  async function startEdit(p: ProjectRow) {
    setBusyId(p.id)
    try {
      const d = await api<{ project: EditableProject }>(`/api/projects/${p.id}`)
      setEditing(d.project)
    } catch (e) {
      toast({ title: 'Could not open plan', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const nameOf = (id: string | null | undefined) => (id ? team.find(e => e.id === id)?.name ?? '—' : '—')
  const filtered = projects?.filter(p => !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.reference.toLowerCase().includes(search.toLowerCase()) || p.client.name.toLowerCase().includes(search.toLowerCase()))

  // Stage distribution per plan (from the video list, capped at pageSize 100)
  function stageSummary(projectId: string): { delivered: number; total: number; top: Array<{ status: string; count: number }> } {
    const rows = (stageRows ?? []).filter(r => r.projectId === projectId)
    const counts = new Map<string, number>()
    for (const r of rows) counts.set(r.status, (counts.get(r.status) ?? 0) + 1)
    const top = [...counts.entries()]
      .filter(([s]) => s !== 'DELIVERED' && s !== 'CANCELLED' && s !== 'ARCHIVED')
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([status, count]) => ({ status, count }))
    return { delivered: counts.get('DELIVERED') ?? 0, total: rows.length, top }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Film className="h-6 w-6 text-primary" /> Monthly Plans</h1>
          <p className="text-muted-foreground text-sm">One plan per client per month — the team, the contracted video count and live stage progress.</p>
        </div>
        {canManageProjects && <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4 mr-1" />Create monthly plan</Button>}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search plans…" className="pl-8" aria-label="Search monthly plans" />
      </div>

      {error && <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !projects && <div className="grid gap-4 md:grid-cols-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-48" />)}</div>}

      {filtered && (
        filtered.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">
            <Film className="h-10 w-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium">No monthly plans yet</p>
            <p className="text-sm mt-1">Create the first plan to contract videos and start the pipeline.</p>
            {canManageProjects && <Button className="mt-4" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4 mr-1" />Create monthly plan</Button>}
          </CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map(p => {
              const vp = p.videoProject
              const contracted = vp?.agreedVideoCount ?? 0
              const prog = stageSummary(p.id)
              const pct = contracted > 0 ? Math.min(100, Math.round((prog.delivered / contracted) * 100)) : 0
              return (
                <Card key={p.id} className="hover:border-primary/40 transition-colors h-full">
                  <CardContent className="pt-5 space-y-3">
                    <Link href={`/app/projects/${p.id}`} className="block group">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold truncate group-hover:underline underline-offset-2">{p.name}</p>
                          <p className="text-xs text-muted-foreground">{p.reference} · {p.client.name}</p>
                        </div>
                        <StatusBadge status={p.status} />
                      </div>
                      {vp?.periodLabel && (
                        <p className="mt-2 text-sm font-medium inline-flex items-center gap-1.5">
                          <CalendarClock className="h-4 w-4 text-primary" />{vp.periodLabel}
                        </p>
                      )}
                      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>Manager: <span className="text-foreground font-medium">{p.manager?.name ?? '—'}</span></span>
                        <span>Content: <span className="text-foreground font-medium">{nameOf(vp?.contentManagerId)}</span></span>
                        <span>Lead DOP: <span className="text-foreground font-medium">{nameOf(vp?.leadDopId)}</span></span>
                        <span>Lead editor: <span className="text-foreground font-medium">{nameOf(vp?.leadEditorId)}</span></span>
                        <span className="col-span-2">Social: <span className="text-foreground font-medium">{nameOf(vp?.socialManagerId)}</span></span>
                      </div>
                    </Link>

                    {contracted > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>{prog.delivered} of {contracted} contracted delivered{vp?.packageNameSnapshot ? ` · ${vp.packageNameSnapshot}` : ''}</span>
                          {prog.top.length > 0 && <span className="truncate ml-2">{prog.top.map(t => `${t.count} ${STAGE_LABELS[t.status] ?? t.status}`).join(' · ')}</span>}
                        </div>
                        <Progress value={pct} className="h-2" aria-label={`${prog.delivered} of ${contracted} videos delivered`} />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Button asChild size="sm" variant="outline"><Link href={`/app/video/planner?projectId=${p.id}`}><PenLine className="h-3.5 w-3.5 mr-1" />Planner</Link></Button>
                        <Button asChild size="sm" variant="outline"><Link href={`/app/video/deliverables?projectId=${p.id}`}><ListVideo className="h-3.5 w-3.5 mr-1" />Videos</Link></Button>
                      </div>
                      {canManageProjects && (
                        <div className="flex items-center gap-1.5">
                          <DuplicateNextMonthButton project={p} onDone={load} />
                          <Button size="sm" variant="outline" onClick={() => startEdit(p)} disabled={busyId === p.id}>
                            {busyId === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Pencil className="h-3.5 w-3.5" />}Edit
                          </Button>
                          <DeleteProjectButton project={p} onDeleted={load} />
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )
      )}

      {editing && <ProjectEditDialog project={editing} onSaved={load} onClose={() => setEditing(null)} isFounder={isFounder} />}
      <CreatePlanDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={load} />
    </div>
  )
}
