'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { api, fmtDate, fmtDateTime, setStoredToken } from '@/lib/client'
import { anyRoleCan } from '@/lib/rbac-shared'
import { StageBadge, STAGE_LABELS, REVIEW_STATUS_LABELS, SOCIAL_STATUS_LABELS } from '@/components/pipeline-status'
import { ReviewLinkManager } from '@/components/review-link-manager'
import { BRIEF_FIELDS } from '@/lib/brief-schema'
import { useMe } from '@/components/app-shell'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Loader2, ArrowLeft, Lock, GitBranch, FileText, Users, MessageSquare, History, Upload, Pin, Video, CheckCircle2, AlertTriangle } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

/**
 * Deliverable workspace — the full production cockpit for ONE contracted video:
 * versioned brief, crew assignment, stage progression (state-machine driven),
 * edit versions, internal discussion, status timeline and social summary.
 */

const MANAGERS = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR']
const CREW_FIELDS = ['writerId', 'editorId', 'dopId', 'photographerId', 'videographerId', 'qcReviewerId', 'socialManagerId'] as const
const DEADLINE_EXEMPT = ['DELIVERED', 'CANCELLED', 'ARCHIVED', 'PUBLISHED']

function day(v: string | null): string {
  return v ? new Date(v).toISOString().slice(0, 10) : ''
}

function isOverdue(deadline: string | null, status: string): boolean {
  return !!deadline && new Date(deadline) < new Date() && !DEADLINE_EXEMPT.includes(status)
}

/* ─────────────────────────────────────────────────────────────────────────
 * Types
 * ──────────────────────────────────────────────────────────────────────── */

interface Emp { id: string; name: string }
interface Employee { id: string; name: string; role: string; roles: string[] }

interface Version {
  id: string; versionNumber: number; previewReference: string | null
  uploadedById: string | null; uploadedByName: string | null
  changeSummary: string | null; reviewStatus: string; internalFeedback: string | null
  approvedAt: string | null; createdAt: string
  comments: Array<{ id: string; authorName: string; authorType: string; onBehalfOfClient?: boolean; recordedByName?: string | null; body: string; timecode: string | null; resolvedAt?: string | null; createdAt: string }>
}

interface BriefRow {
  id: string; versionNumber: number; approvalStatus: string; createdAt: string
  createdById: string | null; content: string
}

interface CommentRow {
  id: string; authorId: string | null; authorName: string; authorType: string
  authorRole: string | null; body: string; isPinned: boolean; createdAt: string
}

interface HistoryRow {
  id: string; fromStatus: string | null; toStatus: string; changedByName: string
  reason: string | null; createdAt: string
}

interface SocialContent {
  status: string; suggestedPostDate: string | null; suggestedPostTime: string | null
  publishedUrl: string | null; campaignName: string | null
}

interface Deliverable {
  id: string; reference: string; number: number; title: string; description: string | null; category: string
  status: string; priority: string; targetPlatform: string | null; aspectRatio: string | null; targetDurationSec: number | null
  projectId: string; videoProjectId: string
  writerId: string | null; editorId: string | null; dopId: string | null
  photographerId: string | null; videographerId: string | null; qcReviewerId: string | null; socialManagerId: string | null
  plannedShootDate: string | null; actualShootDate: string | null; deadline: string | null
  revisionCount: number; revisionAllowance: number; footageBackupVerified: boolean
  blockers: string | null; internalNotes: string | null; clientNotes: string | null
  currentVersionNumber: number; lockedAt: string | null; lockedReason: string | null
  reopenedAt: string | null; reopenReason: string | null
  deliveredAt: string | null; deliveryReference: string | null; cancelReason: string | null
  isReplacement: boolean; replacesId: string | null
  createdAt: string; updatedAt: string
  project: { id: string; name: string; reference: string; client: { id: string; name: string; contactPhone?: string | null; contactEmail?: string | null } }
  videoProject: { id: string; periodLabel: string | null; agreedVideoCount: number } | null
  videographer: Emp | null; editor: Emp | null; writer: Emp | null; dop: Emp | null
  photographer: Emp | null; qcReviewer: Emp | null; socialManager: Emp | null
  replaces: { id: string; reference: string; title: string } | null
  replacedBy: Array<{ id: string; reference: string; title: string }>
  versions: Version[]
  briefVersions: BriefRow[]
  socialContent: SocialContent | null
  comments: CommentRow[]
  statusHistory: HistoryRow[]
  shootLinks: Array<{ session: { id: string; reference: string; title: string; date: string; status: string } }>
}

/* ─────────────────────────────────────────────────────────────────────────
 * Brief tab — editable form of every brief field + version history
 * ──────────────────────────────────────────────────────────────────────── */

const DURATION_KEY = 'durationSec'
const FIELD_LABELS: Record<string, string> = Object.fromEntries(BRIEF_FIELDS.map(f => [f.key as string, f.label]))

function parseBrief(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function normalizeBrief(form: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(form)) {
    const s = String(v ?? '').trim()
    if (!s) continue
    out[k] = k === DURATION_KEY ? Number(s) : s
  }
  return out
}

function BriefApprovalBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    DRAFT: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
    INTERNAL_APPROVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    CLIENT_APPROVED: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
  }
  const labels: Record<string, string> = { DRAFT: 'Draft', INTERNAL_APPROVED: 'Internally approved', CLIENT_APPROVED: 'Client approved' }
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status] ?? styles.DRAFT}`}>{labels[status] ?? status}</span>
}

function BriefHistoryItem({ row }: { row: BriefRow }) {
  const [open, setOpen] = useState(false)
  const content = useMemo(() => parseBrief(row.content), [row.content])
  const entries = Object.entries(content).filter(([, v]) => v !== undefined && String(v).trim() !== '')
  return (
    <div className="rounded-lg border p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Brief v{row.versionNumber}
          <span className="font-normal text-muted-foreground text-xs"> · saved {fmtDateTime(row.createdAt)}</span>
        </p>
        <BriefApprovalBadge status={row.approvalStatus} />
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{entries.length} field{entries.length === 1 ? '' : 's'} filled</p>
        {entries.length > 0 && (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setOpen(o => !o)} aria-expanded={open}>
            {open ? 'Hide fields' : 'Show fields'}
          </Button>
        )}
      </div>
      {open && (
        <div className="grid gap-2 sm:grid-cols-2 text-xs">
          {entries.map(([k, v]) => (
            <div key={k} className="rounded bg-muted px-2.5 py-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{FIELD_LABELS[k] ?? k}</p>
              <p className="mt-0.5 whitespace-pre-wrap break-words max-h-32 overflow-y-auto">{String(v)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function BriefTab({ d, canEdit, canApprove, locked, reload }: { d: Deliverable; canEdit: boolean; canApprove: boolean; locked: boolean; reload: () => void }) {
  const latest = d.briefVersions[0] ?? null
  const latestContent = useMemo(() => (latest ? parseBrief(latest.content) : {}), [latest])
  const [form, setForm] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const init: Record<string, string> = {}
    for (const f of BRIEF_FIELDS) init[f.key as string] = String(latestContent[f.key as string] ?? '')
    init[DURATION_KEY] = latestContent[DURATION_KEY] != null ? String(latestContent[DURATION_KEY]) : ''
    setForm(init)
  }, [latestContent])

  const payload = useMemo(() => normalizeBrief(form), [form])
  // The last saved payload, normalised the same way the form is — equal JSON
  // means there is nothing new to version.
  const savedForm = useMemo(() => {
    const init: Record<string, string> = {}
    for (const f of BRIEF_FIELDS) init[f.key as string] = String(latestContent[f.key as string] ?? '')
    init[DURATION_KEY] = latestContent[DURATION_KEY] != null ? String(latestContent[DURATION_KEY]) : ''
    return init
  }, [latestContent])
  const unchanged = !!latest && JSON.stringify(payload) === JSON.stringify(normalizeBrief(savedForm))
  const editable = canEdit && !locked

  function setField(key: string, value: string) {
    setForm(f => ({ ...f, [key]: value }))
  }

  async function save() {
    setBusy(true)
    try {
      await api(`/api/video/deliverables/${d.id}/brief`, { method: 'POST', body: payload })
      toast({ title: `Brief v${(latest?.versionNumber ?? 0) + 1} saved`, description: 'The previous versions stay in history.' })
      reload()
    } catch (e) {
      toast({ title: 'Brief not saved', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  async function approve() {
    setBusy(true)
    try {
      await api(`/api/video/deliverables/${d.id}/brief`, { method: 'POST', body: { approve: true } })
      toast({ title: `Brief v${latest?.versionNumber} approved`, description: 'Marked as internally approved.' })
      reload()
    } catch (e) {
      toast({ title: 'Approval failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4" />Creative brief</CardTitle>
        <CardDescription>
          {latest
            ? <>Latest version: v{latest.versionNumber} — {latest.approvalStatus === 'DRAFT' ? 'draft' : 'internally approved'}. Saving creates a new version; history is never overwritten.</>
            : 'No brief written yet — fill the fields below and save version 1.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="space-y-4"
          onSubmit={e => { e.preventDefault(); save() }}
        >
          <div className="grid gap-4 md:grid-cols-2">
            {BRIEF_FIELDS.map(f => (
              <div key={f.key as string} className={f.type === 'textarea' ? 'space-y-1.5 md:col-span-2' : 'space-y-1.5'}>
                <Label htmlFor={`brief-${f.key as string}`}>{f.label}</Label>
                {f.type === 'textarea' ? (
                  <Textarea
                    id={`brief-${f.key as string}`}
                    rows={f.key === 'script' || f.key === 'shotList' ? 6 : 3}
                    maxLength={20000}
                    placeholder={f.placeholder}
                    disabled={!editable || busy}
                    value={form[f.key as string] ?? ''}
                    onChange={e => setField(f.key as string, e.target.value)}
                  />
                ) : (
                  <Input
                    id={`brief-${f.key as string}`}
                    maxLength={2000}
                    placeholder={f.placeholder}
                    disabled={!editable || busy}
                    value={form[f.key as string] ?? ''}
                    onChange={e => setField(f.key as string, e.target.value)}
                  />
                )}
              </div>
            ))}
            <div className="space-y-1.5">
              <Label htmlFor="brief-duration">Target duration (seconds)</Label>
              <Input
                id="brief-duration"
                type="number"
                min={1}
                max={3600}
                placeholder="30"
                disabled={!editable || busy}
                value={form[DURATION_KEY] ?? ''}
                onChange={e => setField(DURATION_KEY, e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!editable || busy || !!unchanged}>
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save new version
            </Button>
            {latest && latest.approvalStatus === 'DRAFT' && canApprove && !locked && (
              <Button type="button" variant="outline" disabled={busy} onClick={approve}>
                <CheckCircle2 className="h-4 w-4 mr-1.5" />Approve v{latest.versionNumber}
              </Button>
            )}
            {locked && <p className="text-xs text-muted-foreground">The brief is locked with the client-approved version.</p>}
            {!canEdit && <p className="text-xs text-muted-foreground">Brief editing requires the content team or an assigned crew member.</p>}
          </div>
        </form>

        {d.briefVersions.length > 0 && (
          <div className="space-y-3 pt-4 border-t">
            <p className="text-sm font-medium">Version history ({d.briefVersions.length})</p>
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {d.briefVersions.map(b => <BriefHistoryItem key={b.id} row={b} />)}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
 * Crew tab — assignment selects (writer, DOP, photographer, videographer,
 * editor, QC reviewer, social manager) + deadline
 * ──────────────────────────────────────────────────────────────────────── */

const CREW_FIELDS_CONFIG: Array<{ field: typeof CREW_FIELDS[number]; label: string; groups: string[] }> = [
  { field: 'writerId', label: 'Writer (script)', groups: ['LEAD_SCRIPTWRITER', 'SCRIPTWRITER', 'COPYWRITER', 'CONTENT_MANAGER', 'CONTENT_STRATEGIST', 'CREATIVE_DIRECTOR'] },
  { field: 'dopId', label: 'DOP (director of photography)', groups: ['DOP'] },
  { field: 'photographerId', label: 'Photographer', groups: ['PHOTOGRAPHER'] },
  { field: 'videographerId', label: 'Videographer', groups: ['VIDEOGRAPHER', 'CAMERA_OPERATOR'] },
  { field: 'editorId', label: 'Editor', groups: ['LEAD_VIDEO_EDITOR', 'VIDEO_EDITOR', 'ASSISTANT_VIDEO_EDITOR', 'MOTION_GRAPHICS_ARTIST', 'COLOUR_GRADING_ARTIST', 'SOUND_DESIGNER', 'POST_SUPERVISOR'] },
  { field: 'qcReviewerId', label: 'QC reviewer', groups: ['QC_REVIEWER', 'LEAD_VIDEO_EDITOR'] },
  { field: 'socialManagerId', label: 'Social manager', groups: ['SOCIAL_MEDIA_MANAGER', 'SOCIAL_MEDIA_EXECUTIVE', 'COMMUNITY_MANAGER'] },
]

function CrewTab({ d, team, isAssigner, locked, reload }: { d: Deliverable; team: Employee[]; isAssigner: boolean; locked: boolean; reload: () => void }) {
  const [busy, setBusy] = useState(false)
  const [deadline, setDeadline] = useState(day(d.deadline))
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(
    CREW_FIELDS_CONFIG.map(c => [c.field, (d as unknown as Record<string, string | null>)[c.field] ?? 'none']),
  ))
  const editable = isAssigner && !locked

  function optionsFor(groups: string[]): Employee[] {
    return [...team].sort((a, b) => {
      const ra = a.roles.some(r => groups.includes(r)) ? 0 : 1
      const rb = b.roles.some(r => groups.includes(r)) ? 0 : 1
      return ra - rb || a.name.localeCompare(b.name)
    })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const body: Record<string, unknown> = {}
      for (const c of CREW_FIELDS_CONFIG) {
        body[c.field] = values[c.field] === 'none' ? null : values[c.field]
      }
      if (deadline !== day(d.deadline)) {
        body.deadline = deadline ? new Date(deadline + 'T09:00:00').toISOString() : null
      }
      await api(`/api/video/deliverables/${d.id}`, { method: 'PATCH', body })
      toast({ title: 'Crew saved', description: 'Newly assigned crew members are notified automatically.' })
      reload()
    } catch (err) {
      toast({ title: 'Save failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><Users className="h-4 w-4" />Crew assignment</CardTitle>
        <CardDescription>Who produces this video. Role-matched teammates are listed first; assignments notify the person instantly.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="space-y-4" onSubmit={save}>
          <div className="grid gap-4 md:grid-cols-2">
            {CREW_FIELDS_CONFIG.map(c => (
              <div className="space-y-1.5" key={c.field}>
                <Label htmlFor={`crew-${c.field}`}>{c.label}</Label>
                <Select
                  value={values[c.field]}
                  onValueChange={v => setValues(vals => ({ ...vals, [c.field]: v }))}
                  disabled={!editable || busy}
                >
                  <SelectTrigger id={`crew-${c.field}`} aria-label={c.label}>
                    <SelectValue placeholder="Unassigned" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value="none">Unassigned</SelectItem>
                    {optionsFor(c.groups).map(o => (
                      <SelectItem key={o.id} value={o.id}>{o.name} · {o.role.replaceAll('_', ' ').toLowerCase()}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
            <div className="space-y-1.5">
              <Label htmlFor="crew-deadline">Deadline</Label>
              <Input
                id="crew-deadline"
                type="date"
                disabled={!editable || busy}
                value={deadline}
                onChange={e => setDeadline(e.target.value)}
              />
            </div>
          </div>
          {!editable && (
            <p className="text-xs text-muted-foreground">
              {locked ? 'Crew editing is locked with the client-approved version.' : 'Assignment requires a manager or lead editor role.'}
            </p>
          )}
          <div>
            <Button type="submit" disabled={!editable || busy}>
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save crew
            </Button>
          </div>
        </form>
        <Separator />
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <p><span className="text-muted-foreground">Revisions used:</span> {d.revisionCount} / {d.revisionAllowance}</p>
          <p><span className="text-muted-foreground">Priority:</span> {d.priority.replaceAll('_', ' ').toLowerCase()}</p>
          <p className="sm:col-span-2"><span className="text-muted-foreground">Internal notes:</span> {d.internalNotes ?? '—'}</p>
          <p className="sm:col-span-2"><span className="text-muted-foreground">Blockers:</span> {d.blockers ?? '—'}</p>
        </div>
      </CardContent>
    </Card>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
 * Versions tab — history + upload form (multipart with real progress)
 * ──────────────────────────────────────────────────────────────────────── */

function ReviewBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    PENDING_INTERNAL: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    INTERNAL_REJECTED: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
    PENDING_CLIENT: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
    CLIENT_REJECTED: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
    APPROVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    SUPERSEDED: 'bg-[#181818] text-[#737373] border-[#292929]',
  }
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${colors[status] ?? 'bg-[#181818] text-[#A3A3A3] border-[#292929]'}`}>{REVIEW_STATUS_LABELS[status] ?? status.replaceAll('_', ' ')}</span>
}

function VersionsTab({ deliverableId, versions, nextVersion, canUpload, onDone }: {
  deliverableId: string
  versions: Version[]
  nextVersion: number
  canUpload: boolean
  onDone: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [summary, setSummary] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [resolvingId, setResolvingId] = useState<string | null>(null)

  async function upload(e: FormEvent) {
    e.preventDefault()
    if (!file) return
    setBusy(true); setProgress(0)
    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('POST', `/api/video/deliverables/${deliverableId}/versions`)
        xhr.withCredentials = true
        xhr.upload.onprogress = ev => {
          if (ev.lengthComputable) setProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)))
        }
        xhr.onerror = () => reject(new Error('Network error while uploading — check your connection'))
        xhr.ontimeout = () => reject(new Error('Upload timed out'))
        xhr.onload = () => {
          let data: { error?: string } = {}
          try { data = JSON.parse(xhr.responseText) as { error?: string } } catch { /* non-JSON */ }
          if (xhr.status >= 200 && xhr.status < 300) resolve()
          else {
            if (xhr.status === 401) {
              setStoredToken(null)
              if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
                window.location.href = '/login?expired=1'
              }
            }
            reject(new Error(data.error ?? `Upload failed (${xhr.status})`))
          }
        }
        const fd = new FormData()
        fd.append('file', file)
        fd.append('changeSummary', summary)
        fd.append('submitForInternalReview', 'true')
        xhr.send(fd)
      })
      toast({ title: `Edit v${nextVersion} registered`, description: 'The QC reviewer queue has been notified.' })
      setFile(null); setSummary(''); setProgress(null)
      onDone()
    } catch (err) {
      toast({ title: 'Upload failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
      setProgress(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {canUpload && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><Upload className="h-4 w-4" />Upload edit v{nextVersion}</CardTitle>
            <CardDescription>MP4 / WebM / MOV up to 64 MB (or JPG/PNG stills). Registers as v{nextVersion} and submits it for internal QC review.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={upload}>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="version-file">Export file</Label>
                  <Input
                    id="version-file"
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={e => setFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="version-summary">Change summary</Label>
                  <Input
                    id="version-summary"
                    maxLength={2000}
                    placeholder="What changed in this cut…"
                    disabled={busy}
                    value={summary}
                    onChange={e => setSummary(e.target.value)}
                  />
                </div>
              </div>
              {progress !== null && (
                <div className="space-y-1">
                  <Progress value={progress} aria-label="Upload progress" />
                  <p className="text-xs text-muted-foreground">Uploading… {progress}%</p>
                </div>
              )}
              <Button type="submit" disabled={busy || !file}>
                {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-1.5" />}Register version
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><GitBranch className="h-4 w-4" />Edit versions & reviews</CardTitle>
          <CardDescription>Approvals bind to a specific version — rejections send the editor back with the feedback below.</CardDescription>
        </CardHeader>
        <CardContent>
          {versions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No edit versions registered yet.</p>
          ) : (
            <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
              {versions.map(v => (
                <div key={v.id} className="rounded-lg border p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">v{v.versionNumber} {v.changeSummary ? <span className="font-normal text-muted-foreground">— {v.changeSummary}</span> : null}</p>
                      <p className="text-xs text-muted-foreground">Uploaded by {v.uploadedByName ?? '—'} · {fmtDateTime(v.createdAt)}</p>
                    </div>
                    <ReviewBadge status={v.reviewStatus} />
                  </div>
                  {v.previewReference && (
                    <div className="space-y-1.5">
                      {/\.(mp4|webm|mov)(\?|$)/i.test(v.previewReference) ? (
                        <video controls preload="metadata" src={v.previewReference} className="w-full max-h-56 rounded-md border bg-black" />
                      ) : (
                        <img src={v.previewReference} alt={`Preview of edit version ${v.versionNumber}`} className="w-full max-h-56 rounded-md border object-contain" />
                      )}
                      <p className="text-xs"><a href={v.previewReference} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 break-all">Open preview file</a></p>
                    </div>
                  )}
                  {v.internalFeedback && <p className="text-xs rounded bg-muted px-3 py-2"><strong>Internal review:</strong> {v.internalFeedback}</p>}
                  {v.comments.length > 0 && (
                    <div className="space-y-1.5">
                      {v.comments.map(c => {
                        const isResolved = Boolean(c.resolvedAt)
                        return (
                          <div
                            key={c.id}
                            className={`text-xs rounded px-3 py-2 flex flex-wrap items-start justify-between gap-2 ${
                                isResolved
                                  ? 'bg-emerald-500/10 border border-emerald-500/25 text-[#A3A3A3]'
                                  : c.onBehalfOfClient
                                    ? 'bg-white/5 border border-white/15'
                                    : 'bg-[#181818]'
                            }`}
                          >
                            <p className={`min-w-0 flex-1 ${isResolved ? 'line-through decoration-muted-foreground/50' : ''}`}>
                              <strong>{c.authorName}</strong>
                              {c.onBehalfOfClient && <span className="text-white font-medium"> (client feedback — recorded for {c.recordedByName ?? 'the client'})</span>}
                              {c.timecode ? <span className="text-muted-foreground"> @ {c.timecode}</span> : null}: {c.body}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isResolved && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-emerald-400">
                                  <CheckCircle2 className="h-3 w-3" /> Resolved
                                </span>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[11px]"
                                disabled={resolvingId === c.id}
                                onClick={async () => {
                                  setResolvingId(c.id)
                                  try {
                                    await api(`/api/video/versions/comments/${c.id}`, {
                                      method: 'PATCH',
                                      body: { resolved: !isResolved },
                                    })
                                    toast({ title: isResolved ? 'Comment reopened' : 'Comment marked resolved' })
                                    onDone()
                                  } catch (err) {
                                    toast({
                                      title: 'Could not update comment',
                                      description: err instanceof Error ? err.message : 'Error',
                                      variant: 'destructive',
                                    })
                                  } finally {
                                    setResolvingId(null)
                                  }
                                }}
                              >
                                {resolvingId === c.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : isResolved ? (
                                  'Reopen'
                                ) : (
                                  'Resolve'
                                )}
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
 * Discussion tab — internal thread (pinned first) + post form
 * ──────────────────────────────────────────────────────────────────────── */

function DiscussionTab({ deliverableId, initial, canPost, isManager }: { deliverableId: string; initial: CommentRow[]; canPost: boolean; isManager: boolean }) {
  const [comments, setComments] = useState<CommentRow[]>(initial)
  const [body, setBody] = useState('')
  const [pinned, setPinned] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const reload = useCallback(() => {
    api<{ comments: CommentRow[] }>(`/api/video/deliverables/${deliverableId}/comments`)
      .then(d => setComments(d.comments))
      .catch(e => setErr(e instanceof Error ? e.message : 'Failed to load discussion'))
  }, [deliverableId])
  useEffect(() => { reload() }, [reload])

  async function post(e: FormEvent) {
    e.preventDefault()
    if (!body.trim()) return
    setBusy(true); setErr(null)
    try {
      await api(`/api/video/deliverables/${deliverableId}/comments`, { method: 'POST', body: { body: body.trim(), isPinned: pinned || undefined } })
      setBody(''); setPinned(false)
      reload()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to post')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><MessageSquare className="h-4 w-4" />Internal discussion</CardTitle>
        <CardDescription>Team-only thread — never shared outside the agency. Pinned notes stay on top.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        {comments.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">No notes yet — coordinate the crew here.</p>
        ) : (
          <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
            {comments.map(c => (
              <div key={c.id} className={`rounded-lg border p-3 ${c.isPinned ? 'border-primary/40 bg-muted/60' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs">
                    <span className="font-semibold text-sm">{c.authorName}</span>
                    {c.authorRole ? <span className="text-muted-foreground"> · {c.authorRole.replaceAll('_', ' ').toLowerCase()}</span> : null}
                    <span className="text-muted-foreground"> · {fmtDateTime(c.createdAt)}</span>
                  </p>
                  {c.isPinned && <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary"><Pin className="h-3 w-3" />Pinned</span>}
                </div>
                <p className="text-sm mt-1 whitespace-pre-wrap">{c.body}</p>
              </div>
            ))}
          </div>
        )}
        {canPost && (
          <form className="flex flex-col gap-2 border-t pt-4" onSubmit={post}>
            <Textarea
              rows={3}
              maxLength={4000}
              placeholder="Write a note for the team…"
              aria-label="New comment"
              disabled={busy}
              value={body}
              onChange={e => setBody(e.target.value)}
            />
            <div className="flex items-center justify-between gap-3">
              {isManager && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Checkbox checked={pinned} onCheckedChange={v => setPinned(v === true)} disabled={busy} aria-label="Pin comment to top" />
                  Pin to top
                </label>
              )}
              <Button type="submit" size="sm" disabled={busy || !body.trim()}>
                {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Post note
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
 * Timeline tab
 * ──────────────────────────────────────────────────────────────────────── */

function TimelineTab({ history }: { history: HistoryRow[] }) {
  if (history.length === 0) return (
    <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No recorded transitions yet.</CardContent></Card>
  )
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><History className="h-4 w-4" />Status timeline</CardTitle>
        <CardDescription>Every stage move — who, when, and why.</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="relative space-y-5 border-l pl-5 ml-2">
          {history.map(h => (
            <li key={h.id} className="relative">
              <span className="absolute -left-[27px] top-1 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary" aria-hidden="true" />
              <p className="text-sm font-medium">
                {h.fromStatus ? `${STAGE_LABELS[h.fromStatus] ?? h.fromStatus} → ` : 'Started at '}{STAGE_LABELS[h.toStatus] ?? h.toStatus}
              </p>
              <p className="text-xs text-muted-foreground">
                {h.changedByName} · {fmtDateTime(h.createdAt)}
              </p>
              {h.reason && <p className="text-xs rounded bg-muted px-3 py-1.5 mt-1">{h.reason}</p>}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}

/* ─────────────────────────────────────────────────────────────────────────
 * Page
 * ──────────────────────────────────────────────────────────────────────── */

export default function DeliverableWorkspacePage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { me } = useMe()
  const [data, setData] = useState<{ deliverable: Deliverable; allowedTransitions: string[] } | null>(null)
  const [team, setTeam] = useState<Employee[]>([])
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyTo, setBusyTo] = useState<string | null>(null)
  const [reasonDialog, setReasonDialog] = useState<{ to: string } | null>(null)
  const [reason, setReason] = useState('')

  // Client-feedback recording (PM / authorised account managers)
  const canRecordClientFeedback = (me?.roles ?? (me ? [me.role] : [])).some(r => ['OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER', 'PROJECT_MANAGER', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CLIENT_SUCCESS_MANAGER'].includes(r))
  const [cfOpen, setCfOpen] = useState(false)
  const [cfDecision, setCfDecision] = useState<'APPROVED' | 'REVISION_REQUESTED' | 'COMMENT'>('APPROVED')
  const [cfComment, setCfComment] = useState('')
  const [cfTimecode, setCfTimecode] = useState('')
  const [cfContact, setCfContact] = useState('')
  const [cfBusy, setCfBusy] = useState(false)

  const load = useCallback(() => {
    if (!id) return
    api<{ deliverable: Deliverable; allowedTransitions: string[] }>(`/api/video/deliverables/${id}`)
      .then(setData)
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load deliverable'))
  }, [id])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    api<{ employees: Employee[] }>('/api/team?pageSize=100').then(d => setTeam(d.employees)).catch(() => {})
  }, [])

  const roles = me?.roles && me.roles.length ? me.roles : (me ? [me.role] : [])
  const isManager = roles.some(r => MANAGERS.includes(r))
  const isAssigner = isManager || roles.includes('LEAD_VIDEO_EDITOR')
  const isCrew = data ? CREW_FIELDS.some(f => (data.deliverable as unknown as Record<string, unknown>)[f] === me?.userId) : false

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Cannot open this video</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>{error}</p>
          <Button variant="outline" size="sm" onClick={() => router.push('/app/video/deliverables')}>
            <ArrowLeft className="h-4 w-4 mr-1" />Back to videos
          </Button>
        </AlertDescription>
      </Alert>
    )
  }
  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-96" />
        <Skeleton className="h-24" />
        <Skeleton className="h-72" />
      </div>
    )
  }

  const d = data.deliverable
  const locked = !!d.lockedAt
  const overdue = isOverdue(d.deadline, d.status)
  const canVerifyFootage = isManager || roles.some(r => ['DOP', 'VIDEOGRAPHER', 'PHOTOGRAPHER'].includes(r))
  const canEditBrief = anyRoleCan(roles, 'briefs.edit') || isCrew || isManager
  const canApproveBrief = anyRoleCan(roles, 'briefs.approve')
  const canUploadVersion =
    (anyRoleCan(roles, 'versions.upload') || isManager || d.editorId === me?.userId) &&
    ['EDITING', 'EDITING_CORRECTIONS'].includes(d.status) &&
    !locked

  // Reason-required transitions: cancellation, delivery metadata, and
  // reopening a locked client-approved version.
  function needsReason(to: string): boolean {
    if (to === 'CANCELLED' || to === 'DELIVERED') return true
    if (locked && d.status === 'CLIENT_APPROVED' && to !== 'SCHEDULED' && to !== 'DELIVERED') return true
    return false
  }

  async function recordClientFeedback(e: FormEvent) {
    e.preventDefault()
    if (!data) return
    if (cfDecision !== 'COMMENT' && !cfComment.trim()) {
      toast({ title: 'Missing feedback', description: 'Record what the client said before submitting.', variant: 'destructive' })
      return
    }
    setCfBusy(true)
    try {
      await api(`/api/video/deliverables/${data.deliverable.id}/client-review`, {
        method: 'POST',
        body: {
          decision: cfDecision,
          comment: cfComment.trim() || undefined,
          timecode: cfTimecode.trim() || undefined,
          clientContact: cfContact.trim() || undefined,
        },
      })
      setCfBusy(false)
      toast({
        title: cfDecision === 'APPROVED' ? 'Client approval recorded'
          : cfDecision === 'REVISION_REQUESTED' ? 'Client revision request recorded'
            : 'Client feedback recorded',
        description: 'The decision is on the version thread and the timeline.',
      })
      setCfOpen(false); setCfComment(''); setCfTimecode('')
      load()
    } catch (err) {
      setCfBusy(false)
      toast({ title: 'Recording failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    }
  }

  async function transition(to: string, reasonText?: string): Promise<boolean> {
    setBusyTo(to); setActionError(null)
    try {
      await api(`/api/video/deliverables/${d.id}/transition`, { method: 'POST', body: { to, ...(reasonText ? { reason: reasonText } : {}) } })
      toast({ title: `Moved to ${STAGE_LABELS[to] ?? to}`, description: `Video ${String(d.number).padStart(2, '0')} — ${d.title}` })
      load()
      return true
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Transition failed')
      return false
    } finally {
      setBusyTo(null)
    }
  }

  function pressTransition(to: string) {
    if (needsReason(to)) {
      setReason('')
      setReasonDialog({ to })
      return
    }
    transition(to)
  }

  async function confirmReasonDialog() {
    if (!reasonDialog) return
    const to = reasonDialog.to
    if (needsReason(to) && !reason.trim()) return
    if (await transition(to, reason.trim() || undefined)) setReasonDialog(null)
  }

  async function verifyFootage() {
    try {
      await api(`/api/video/deliverables/${d.id}`, { method: 'PATCH', body: { footageBackupVerified: true } })
      toast({ title: 'Footage backup verified', description: 'The footage can now be marked ready.' })
      load()
    } catch (e) {
      toast({ title: 'Verification failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' })
    }
  }

  const reasonLabel = reasonDialog
    ? reasonDialog.to === 'CANCELLED' ? 'Cancellation reason'
      : reasonDialog.to === 'DELIVERED' ? 'Delivery reference (link or handover note)'
        : locked ? 'Reopen reason' : 'Reason'
    : ''

  const transitions = data.allowedTransitions

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Button variant="ghost" size="sm" className="mb-2 -ml-2" onClick={() => router.push('/app/video/deliverables')}>
          <ArrowLeft className="h-4 w-4 mr-1" />Videos
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-3xl font-bold tracking-tight text-primary/90 leading-none">{String(d.number).padStart(2, '0')}</span>
              <h1 className="text-2xl font-bold truncate">Video {String(d.number).padStart(2, '0')} — {d.title}</h1>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              {d.reference} · <Link href={`/app/projects/${d.project.id}`} className="underline underline-offset-2">{d.project.name}</Link> · {d.project.client.name}
              {d.videoProject?.periodLabel ? <> · {d.videoProject.periodLabel}</> : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StageBadge status={d.status} />
            {d.deadline && (
              <span className={`text-xs ${overdue ? 'text-rose-400 font-semibold inline-flex items-center gap-1' : 'text-muted-foreground'}`}>
                {overdue && <AlertTriangle className="h-3.5 w-3.5" aria-label="Overdue" />}Due {fmtDate(d.deadline)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Locked banner */}
      {locked && (
        <Alert className="border-primary/30 bg-primary/5">
          <Lock className="h-4 w-4" />
          <AlertTitle>Client approved version locked</AlertTitle>
          <AlertDescription>
            The approved edit is frozen — crew and brief editing is disabled.
            {d.lockedReason ? <> Lock reason: {d.lockedReason}.</> : null}
            {d.reopenedAt ? <> It was reopened on {fmtDateTime(d.reopenedAt)}{d.reopenReason ? ` — ${d.reopenReason}` : ''}.</> : null}
            {' '}Only leadership can reopen it, with a recorded reason.
          </AlertDescription>
        </Alert>
      )}

      {actionError && <Alert variant="destructive"><AlertTitle>Action failed</AlertTitle><AlertDescription>{actionError}</AlertDescription></Alert>}

      {/* Stage progression */}
      {(transitions.length > 0 || (d.status === 'FOOTAGE_UPLOADING' && !d.footageBackupVerified)) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Stage progression</CardTitle>
            <CardDescription>Permitted next stages for your roles — the server validates every move and records the timeline.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            {d.status === 'FOOTAGE_UPLOADING' && !d.footageBackupVerified && (
              <Alert className="flex-1">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="flex flex-wrap items-center gap-3">
                  <span>Footage backup must be verified before marking footage ready.</span>
                  {canVerifyFootage && <Button size="sm" variant="outline" onClick={verifyFootage}>Verify footage backup</Button>}
                </AlertDescription>
              </Alert>
            )}
            {transitions.map(to => (
              <Button
                key={to}
                size="sm"
                variant={to === 'CANCELLED' ? 'destructive' : to === 'CONTENT_APPROVED' || to === 'QC_APPROVED' || to === 'CLIENT_APPROVED' ? 'default' : 'outline'}
                disabled={busyTo !== null || (to === 'FOOTAGE_READY' && !d.footageBackupVerified)}
                onClick={() => pressTransition(to)}
              >
                {busyTo === to && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                {to === 'CANCELLED' ? 'Cancel video'
                  : to === 'CONTENT_REVIEW' ? 'Submit for content review'
                    : to === 'CONTENT_APPROVED' ? 'Approve script'
                      : to === 'WRITING' ? 'Request changes'
                        : `Move to ${STAGE_LABELS[to] ?? to}`}
              </Button>
            ))}
            {transitions.length === 0 && (
              <p className="text-sm text-muted-foreground">No further stages available for your roles from {STAGE_LABELS[d.status] ?? d.status}.</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tokenized client review links — no login required for the client */}
      {isManager && (
        <ReviewLinkManager
          deliverableId={d.id}
          deliverableTitle={d.title}
          projectName={d.project.name}
          clientName={d.project.client.name}
          clientPhone={d.project.client.contactPhone}
          clientEmail={d.project.client.contactEmail}
          latestVersionId={d.versions[0]?.id ?? null}
          isOwner={roles.includes('OWNER')}
        />
      )}

      {/* Client feedback — recorded by the PM / account manager on the client's behalf (no client portal) */}
      {canRecordClientFeedback && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><MessageSquare className="h-4 w-4 text-primary" />Client feedback &amp; approval</CardTitle>
            <CardDescription>
              {d.status === 'CLIENT_REVIEW'
                ? 'This video is in client review. Collect the client\u2019s decision and record it here — approval moves the video forward automatically.'
                : 'Record client feedback or approval gathered through your own communication with them.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button size="sm" variant={d.status === 'CLIENT_REVIEW' ? 'default' : 'outline'} onClick={() => setCfOpen(true)}>
              <MessageSquare className="h-4 w-4 mr-1.5" />Record client feedback
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Client feedback recording dialog */}
      <Dialog open={cfOpen} onOpenChange={setCfOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Record client feedback</DialogTitle>
            <DialogDescription>
              You are recording feedback on the client&apos;s behalf — it is saved to the version thread, timeline and audit log under your name.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={recordClientFeedback} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Client&apos;s decision</Label>
              <Select value={cfDecision} onValueChange={v => setCfDecision(v as typeof cfDecision)}>
                <SelectTrigger aria-label="Client decision"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="APPROVED">Approved (client is happy with this version)</SelectItem>
                  <SelectItem value="REVISION_REQUESTED">Revision requested (client wants changes)</SelectItem>
                  <SelectItem value="COMMENT">Comment only (no decision)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-comment">What the client said</Label>
              <Textarea id="cf-comment" rows={3} maxLength={4000} value={cfComment} onChange={e => setCfComment(e.target.value)} placeholder="e.g. Client loved the pacing — asked to shorten the intro." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cf-timecode">Timestamp (optional)</Label>
                <Input id="cf-timecode" value={cfTimecode} onChange={e => setCfTimecode(e.target.value)} placeholder="MM:SS e.g. 00:07" maxLength={5} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-contact">Client contact (optional)</Label>
                <Input id="cf-contact" value={cfContact} onChange={e => setCfContact(e.target.value)} placeholder="Who you spoke to" maxLength={120} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCfOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={cfBusy}>{cfBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Record</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Tabs defaultValue="brief">
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="brief"><FileText className="h-3.5 w-3.5 mr-1" />Brief</TabsTrigger>
              <TabsTrigger value="crew"><Users className="h-3.5 w-3.5 mr-1" />Crew</TabsTrigger>
              <TabsTrigger value="versions"><GitBranch className="h-3.5 w-3.5 mr-1" />Versions</TabsTrigger>
              <TabsTrigger value="discussion"><MessageSquare className="h-3.5 w-3.5 mr-1" />Discussion</TabsTrigger>
              <TabsTrigger value="timeline"><History className="h-3.5 w-3.5 mr-1" />Timeline</TabsTrigger>
            </TabsList>
            <TabsContent value="brief" className="mt-4">
              <BriefTab d={d} canEdit={canEditBrief} canApprove={canApproveBrief} locked={locked} reload={load} />
            </TabsContent>
            <TabsContent value="crew" className="mt-4">
              <CrewTab d={d} team={team} isAssigner={isAssigner} locked={locked} reload={load} />
            </TabsContent>
            <TabsContent value="versions" className="mt-4">
              <VersionsTab deliverableId={d.id} versions={d.versions} nextVersion={d.currentVersionNumber + 1} canUpload={canUploadVersion} onDone={load} />
            </TabsContent>
            <TabsContent value="discussion" className="mt-4">
              <DiscussionTab deliverableId={d.id} initial={d.comments} canPost={isManager || isCrew} isManager={isManager} />
            </TabsContent>
            <TabsContent value="timeline" className="mt-4">
              <TimelineTab history={d.statusHistory} />
            </TabsContent>
          </Tabs>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">Production details</CardTitle></CardHeader>
            <CardContent className="text-sm space-y-2">
              <p><span className="text-muted-foreground">Video:</span> {String(d.number).padStart(2, '0')} of {d.videoProject?.agreedVideoCount ?? '—'} in the plan</p>
              <p><span className="text-muted-foreground">Category:</span> {d.category.replaceAll('_', ' ').toLowerCase()}</p>
              <p><span className="text-muted-foreground">Platform / format:</span> {d.targetPlatform ?? '—'} · {d.aspectRatio ?? '—'}{d.targetDurationSec ? ` · ${d.targetDurationSec}s` : ''}</p>
              <p><span className="text-muted-foreground">Deadline:</span> {d.deadline ? fmtDate(d.deadline) : '—'}</p>
              <p><span className="text-muted-foreground">Planned shoot:</span> {fmtDate(d.plannedShootDate)}</p>
              <p><span className="text-muted-foreground">Revisions:</span> {d.revisionCount} / {d.revisionAllowance} used</p>
              <p><span className="text-muted-foreground">Footage backup verified:</span> {d.footageBackupVerified ? 'Yes' : 'No'}</p>
              {d.isReplacement && d.replaces && (
                <p className="pt-2 border-t"><span className="text-muted-foreground">Replaces:</span> <Link href={`/app/video/deliverables/${d.replaces.id}`} className="underline">{d.replaces.title}</Link></p>
              )}
              {d.replacedBy.length > 0 && (
                <p><span className="text-muted-foreground">Replaced by:</span> {d.replacedBy.map(r => <Link key={r.id} href={`/app/video/deliverables/${r.id}`} className="underline mr-1">{r.title}</Link>)}</p>
              )}
              {d.cancelReason && <p className="text-xs text-rose-400"><span className="text-muted-foreground">Cancel reason:</span> {d.cancelReason}</p>}
              {d.deliveredAt && <p className="pt-2 border-t"><span className="text-muted-foreground">Delivered:</span> {fmtDateTime(d.deliveredAt)}{d.deliveryReference ? ` · ${d.deliveryReference}` : ''}</p>}
            </CardContent>
          </Card>

          {/* Social content summary — read-only, managed in the social workspace */}
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Video className="h-4 w-4" />Social content</CardTitle></CardHeader>
            <CardContent className="text-sm space-y-2">
              {d.socialContent ? (
                <>
                  <p><span className="text-muted-foreground">Status:</span> <span className="font-medium">{SOCIAL_STATUS_LABELS[d.socialContent.status] ?? d.socialContent.status}</span></p>
                  {d.socialContent.campaignName && <p><span className="text-muted-foreground">Campaign:</span> {d.socialContent.campaignName}</p>}
                  {d.socialContent.suggestedPostDate && (
                    <p><span className="text-muted-foreground">Suggested post:</span> {fmtDate(d.socialContent.suggestedPostDate)}{d.socialContent.suggestedPostTime ? ` · ${d.socialContent.suggestedPostTime}` : ''}</p>
                  )}
                  {d.socialContent.publishedUrl && (
                    <p className="truncate"><a href={d.socialContent.publishedUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">Published post</a></p>
                  )}
                  <p className="text-xs text-muted-foreground">Captions and scheduling are managed in the Social workspace.</p>
                </>
              ) : (
                <p className="text-muted-foreground text-xs">No social copy yet — it appears here once the video reaches social prep.</p>
              )}
            </CardContent>
          </Card>

          {d.shootLinks.length > 0 && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Linked shoots</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {d.shootLinks.map(l => (
                  <Link key={l.session.id} href={`/app/video/shoots/${l.session.id}`} className="block rounded-md border px-3 py-2 hover:border-primary/40">
                    <p className="text-sm font-medium truncate">{l.session.title}</p>
                    <p className="text-xs text-muted-foreground">{fmtDate(l.session.date)} · {l.session.status.replaceAll('_', ' ').toLowerCase()}</p>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Reason dialog for cancel / delivery / reopen transitions */}
      <Dialog open={reasonDialog !== null} onOpenChange={o => { if (!o) setReasonDialog(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reasonDialog?.to === 'CANCELLED' ? 'Cancel this video' : reasonDialog?.to === 'DELIVERED' ? 'Mark as delivered' : `Move to ${reasonDialog ? STAGE_LABELS[reasonDialog.to] ?? reasonDialog.to : ''}`}
            </DialogTitle>
            <DialogDescription>
              {reasonDialog?.to === 'CANCELLED'
                ? 'The cancelled record is preserved for the audit trail. Tell the crew why.'
                : reasonDialog?.to === 'DELIVERED'
                  ? 'Record the final delivery reference (download link or handover note).'
                  : 'This move needs a recorded reason.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="transition-reason">{reasonLabel} *</Label>
            <Textarea id="transition-reason" rows={3} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReasonDialog(null)}>Cancel</Button>
            <Button onClick={confirmReasonDialog} disabled={busyTo !== null || (reasonDialog ? needsReason(reasonDialog.to) && !reason.trim() : true)}>
              {busyTo !== null && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
