'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { api, fmtDate, fmtDateTime } from '@/lib/client'
import { StageBadge, REVIEW_STATUS_LABELS } from '@/components/pipeline-status'
import { StatusBadge, PriorityBadge } from '@/components/status-badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Loader2, ShieldCheck, ArrowLeft, FileText, Clock, AlertTriangle, CheckCircle2, XCircle, Timer } from 'lucide-react'
import { useMe } from '@/components/app-shell'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

// ── constants (client-side mirror of the server's QC capability gate) ──────
const QC_ROLES = [
  'QC_REVIEWER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'CREATIVE_DIRECTOR',
  'OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'CONTENT_MANAGER',
]
const TIMECODE_RE = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/
const SCROLLBAR = '[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#333333] [&::-webkit-scrollbar-track]:bg-transparent'
const PRIORITY_WEIGHT: Record<string, number> = { URGENT: 4, HIGH: 3, MEDIUM: 2, LOW: 1 }

// ── types ──────────────────────────────────────────────────────────────────
interface QueueVersion {
  id: string; versionNumber: number; reviewStatus: string; previewReference: string | null
  changeSummary: string | null; uploadedByName: string | null; createdAt: string
}
interface QcQueueItem {
  id: string; reference: string; number: number; title: string; status: string; priority: string
  deadline: string | null; updatedAt: string | null; currentVersionNumber: number
  project: { id: string; name: string; client: { name: string } }
  editor: { id: string; name: string } | null
  qcReviewer: { id: string; name: string } | null
  currentVersion: QueueVersion | null
  versionCount: number
}
interface DeliverableRow {
  id: string; reference: string; number: number; title: string; status: string; priority: string
  deadline: string | null; updatedAt: string | null; currentVersionNumber: number
  project: { id: string; name: string; reference: string; clientId: string | null; client: { name: string } }
  editor: { id: string; name: string } | null
  qcReviewer: { id: string; name: string } | null
  _count: { versions: number }
}
interface WsComment {
  id: string; authorType: string; authorName: string; timecode: string | null
  body: string; createdAt: string
}
interface WsVersion {
  id: string; versionNumber: number; reviewStatus: string; previewReference: string | null
  changeSummary: string | null; uploadedById: string | null; uploadedByName: string | null
  internalReviewerId: string | null; internalFeedback: string | null; approvedAt: string | null
  createdAt: string; comments: WsComment[]
}
interface WsDeliverable {
  id: string; reference: string; number: number; title: string; status: string; priority: string
  deadline: string | null; targetPlatform: string | null; aspectRatio: string | null
  targetDurationSec: number | null; revisionCount: number; revisionAllowance: number
  currentVersionNumber: number; updatedAt: string
  project: { id: string; name: string; reference: string; client: { id: string; name: string } }
  editor: { id: string; name: string } | null
  videographer: { id: string; name: string } | null
  writer: { id: string; name: string } | null
  dop: { id: string; name: string } | null
  qcReviewer: { id: string; name: string } | null
  socialManager: { id: string; name: string } | null
}
interface WsBrief {
  id: string; versionNumber: number; approvalStatus: string; createdAt: string
  content: Record<string, unknown> | null
}
interface WorkspaceData {
  deliverable: WsDeliverable
  versions: WsVersion[]
  brief: WsBrief | null
}

// ── helpers ────────────────────────────────────────────────────────────────
function secondsToTimecode(sec: number): string {
  const s = Math.floor(sec)
  const mm = Math.floor(s / 60)
  const ss = s % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

/** Normalize a stored timecode for display: 7:12 → 07:12 (h:mm:ss kept). */
function fmtTimecode(tc: string): string {
  const m = tc.match(TIMECODE_RE)
  if (!m) return tc
  if (m[3] !== undefined) return `${m[1].padStart(2, '0')}:${m[2]}:${m[3]}`
  return `${m[1].padStart(2, '0')}:${m[2]}`
}

const BRIEF_DISPLAY: Array<{ label: string; key: string }> = [
  { label: 'Creative concept', key: 'concept' },
  { label: 'Objective', key: 'objective' },
  { label: 'Target audience', key: 'targetAudience' },
  { label: 'Opening hook', key: 'hook' },
  { label: 'Complete script', key: 'script' },
  { label: 'Shot list', key: 'shotList' },
  { label: 'Camera directions', key: 'cameraDirections' },
  { label: 'Voiceover', key: 'voiceover' },
  { label: 'Music direction', key: 'musicDirection' },
  { label: 'Editing instructions', key: 'editingInstructions' },
  { label: 'CTA', key: 'cta' },
  { label: 'Reference videos', key: 'referenceVideos' },
]

// ── page ────────────────────────────────────────────────────────────────────
export default function QcPage() {
  const { me, loading: meLoading } = useMe()
  const qcCapable = me ? (me.roles ?? [me.role]).some(r => QC_ROLES.includes(r)) : false

  const [queue, setQueue] = useState<QcQueueItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const load = useCallback(() => {
    // Primary queue: the deliverables list (crew + counts)
    const listP = api<{ deliverables: DeliverableRow[] }>('/api/video/deliverables?status=INTERNAL_REVIEW&pageSize=100')
    // QC-capable roles also pull the versions queue — the deliverables list is
    // assignment-scoped for pure QC reviewers / lead editors, this one is not.
    const queueP = qcCapable
      ? api<{ queue: QcQueueItem[] }>('/api/video/versions?status=INTERNAL_REVIEW').catch(() => null)
      : Promise.resolve(null)

    Promise.all([listP, queueP])
      .then(([list, extra]) => {
        setQueue(prev => {
          const merged = new Map<string, QcQueueItem>()
          for (const item of extra?.queue ?? []) merged.set(item.id, item)
          for (const r of list.deliverables) {
            if (merged.has(r.id)) continue
            merged.set(r.id, {
              id: r.id, reference: r.reference, number: r.number, title: r.title,
              status: r.status, priority: r.priority, deadline: r.deadline, updatedAt: r.updatedAt,
              currentVersionNumber: r.currentVersionNumber,
              project: { id: r.project.id, name: r.project.name, client: { name: r.project.client.name } },
              editor: r.editor, qcReviewer: r.qcReviewer,
              currentVersion: null, versionCount: r._count?.versions ?? 0,
            })
          }
          const items = [...merged.values()].sort((a, b) => {
            const da = a.deadline ? new Date(a.deadline).getTime() : Number.POSITIVE_INFINITY
            const db = b.deadline ? new Date(b.deadline).getTime() : Number.POSITIVE_INFINITY
            if (da !== db) return da - db
            return (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0)
          })
          return items
        })
        setError(null)
      })
      .catch(e => {
        setError(e instanceof Error ? e.message : 'Failed to load the QC queue')
        setQueue([])
      })
  }, [qcCapable])

  useEffect(() => {
    if (meLoading) return
    load()
  }, [meLoading, load])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" /> Quality control
          </h1>
          <p className="text-muted-foreground text-sm">
            Internal review queue — watch the latest edit, compare versions and decide with timestamped feedback.
          </p>
        </div>
        {queue && queue.length > 0 && (
          <Badge variant="secondary" className="text-xs">
            {queue.length} awaiting QC{queue.filter(q => !q.qcReviewer).length > 0 ? ` · ${queue.filter(q => !q.qcReviewer).length} unassigned` : ''}
          </Badge>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Failed to load</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!error && !queue && (
        <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      )}

      {queue && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          {/* Queue */}
          <div className={cn('space-y-3', selectedId && 'hidden lg:block')}>
            {queue.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  <ShieldCheck className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">Queue is clear</p>
                  <p className="text-sm mt-1">No videos are waiting for internal review right now.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto lg:pr-2 lg:sticky lg:top-20">
                {queue.map(item => {
                  const overdue = item.deadline && new Date(item.deadline) < new Date()
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      aria-pressed={selectedId === item.id}
                      className={cn(
                        'w-full text-left rounded-xl transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                        selectedId === item.id && 'ring-1 ring-primary',
                      )}
                    >
                      <Card className={cn('hover:border-primary/40 transition-colors', overdue && 'border-rose-300')}>
                        <CardContent className="p-4 space-y-1.5">
                          <p className="text-sm font-semibold leading-snug">
                            Video {String(item.number).padStart(2, '0')} — {item.title}
                            {item.currentVersionNumber > 0 && <span className="text-muted-foreground font-normal"> · v{item.currentVersionNumber}</span>}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.project.client.name} · {item.project.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Editor: {item.editor?.name ?? 'Unassigned'}
                            {item.qcReviewer ? ` · QC: ${item.qcReviewer.name}` : ' · QC unassigned'}
                          </p>
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {item.deadline
                              ? <>Due {fmtDate(item.deadline)}{overdue && <span className="text-rose-400 font-medium"> · overdue</span>}</>
                              : 'No deadline'}
                            {item.updatedAt ? ` · updated ${fmtDateTime(item.updatedAt)}` : ''}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <StageBadge status={item.status} compact />
                            <PriorityBadge priority={item.priority} />
                          </div>
                        </CardContent>
                      </Card>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Workspace / placeholder */}
          <div className={cn(!selectedId && 'hidden lg:block')}>
            {selectedId ? (
              <QcWorkspace
                key={selectedId}
                id={selectedId}
                qcCapable={qcCapable}
                onBack={() => setSelectedId(null)}
                onQueueChanged={load}
              />
            ) : (
              <Card className="hidden lg:block">
                <CardContent className="py-16 text-center text-muted-foreground">
                  <ShieldCheck className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">Select a video to review</p>
                  <p className="text-sm mt-1">The workspace opens the latest edit with side-by-side version compare.</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── version compare panel ───────────────────────────────────────────────────
function VersionSlot({
  title, versions, value, onChange, videoRef, capture,
}: {
  title: string
  versions: WsVersion[]
  value: string | null
  onChange: (id: string | null) => void
  videoRef?: React.RefObject<HTMLVideoElement | null>
  capture?: () => void
}) {
  const v = versions.find(x => x.id === value) ?? null
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {v && <Badge variant="outline" className="text-[11px]">v{v.versionNumber} · {REVIEW_STATUS_LABELS[v.reviewStatus] ?? v.reviewStatus}</Badge>}
        </div>
        <Select value={value ?? 'none'} onValueChange={val => onChange(val === 'none' ? null : val)}>
          <SelectTrigger className="h-8" aria-label={`${title} version`}>
            <SelectValue placeholder="Select a version" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No version selected</SelectItem>
            {versions.map(x => (
              <SelectItem key={x.id} value={x.id}>
                v{x.versionNumber} · {REVIEW_STATUS_LABELS[x.reviewStatus] ?? x.reviewStatus}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="space-y-3">
        {!v ? (
          <div className="aspect-video rounded-md border flex items-center justify-center text-sm text-muted-foreground">
            No version selected
          </div>
        ) : v.previewReference ? (
          <video
            ref={videoRef}
            src={v.previewReference}
            controls
            preload="metadata"
            playsInline
            className="w-full max-h-[60vh] rounded-md bg-black"
            aria-label={`Preview of version ${v.versionNumber}`}
          />
        ) : (
          <div className="aspect-video rounded-md border bg-muted/40 flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground px-4 text-center">
            <FileText className="h-8 w-8 opacity-30" />
            <p>No preview file registered for v{v.versionNumber}.</p>
            {v.changeSummary && <p className="text-xs italic">&ldquo;{v.changeSummary}&rdquo;</p>}
          </div>
        )}
        {v && (
          <div className="text-xs text-muted-foreground space-y-1">
            <p>
              Uploaded by {v.uploadedByName ?? '—'} · {fmtDateTime(v.createdAt)}
            </p>
            {v.changeSummary && <p className="italic">&ldquo;{v.changeSummary}&rdquo;</p>}
            {capture && v.previewReference && (
              <Button type="button" variant="outline" size="sm" onClick={capture} className="mt-1">
                <Timer className="h-3.5 w-3.5" /> Capture player time as timecode
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ── workspace ───────────────────────────────────────────────────────────────
function QcWorkspace({ id, qcCapable, onBack, onQueueChanged }: {
  id: string
  qcCapable: boolean
  onBack: () => void
  onQueueChanged: () => void
}) {
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [prevId, setPrevId] = useState<string | null>(null)
  const [currId, setCurrId] = useState<string | null>(null)

  const [timecode, setTimecode] = useState('')
  const [commentBody, setCommentBody] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)

  const [rejectOpen, setRejectOpen] = useState(false)
  const [notes, setNotes] = useState('')
  const [deciding, setDeciding] = useState(false)

  const currentVideoRef = useRef<HTMLVideoElement>(null)

  const load = useCallback(() => {
    api<WorkspaceData>(`/api/video/deliverables/${id}/versions`)
      .then(d => {
        setData(d)
        setCurrId(state => state ?? d.versions[0]?.id ?? null)
        setPrevId(state => state ?? d.versions[1]?.id ?? null)
        setError(null)
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load the review workspace'))
  }, [id])

  useEffect(() => { load() }, [load])

  const versions = data?.versions ?? []
  const curr = versions.find(v => v.id === currId) ?? null
  const deliverable = data?.deliverable ?? null

  async function postComment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!curr) return
    const body = commentBody.trim()
    if (!body) return
    const tc = timecode.trim()
    if (tc && !TIMECODE_RE.test(tc)) {
      toast({ title: 'Invalid timecode', description: 'Use mm:ss (e.g. 00:07) or h:mm:ss.', variant: 'destructive' })
      return
    }
    setCommentBusy(true)
    try {
      await api(`/api/video/versions/${curr.id}`, { method: 'PUT', body: { body, ...(tc ? { timecode: tc } : {}) } })
      toast({ title: 'Feedback added', description: `Note saved on v${curr.versionNumber}${tc ? ` at ${fmtTimecode(tc)}` : ''}.` })
      setCommentBody('')
      setTimecode('')
      load()
    } catch (err) {
      toast({ title: 'Could not add feedback', description: err instanceof Error ? err.message : 'Failed', variant: 'destructive' })
    } finally {
      setCommentBusy(false)
    }
  }

  function captureTimecode() {
    const t = currentVideoRef.current?.currentTime
    if (t == null || Number.isNaN(t)) return
    setTimecode(secondsToTimecode(t))
  }

  async function decide(decision: 'APPROVED' | 'REJECTED', reason?: string) {
    if (!curr) return
    setDeciding(true)
    try {
      await api(`/api/video/versions/${curr.id}/review`, {
        method: 'POST',
        body: { decision, ...(reason ? { reason } : {}) },
      })
      toast({
        title: decision === 'APPROVED' ? 'Version approved' : 'Version rejected',
        description: decision === 'APPROVED'
          ? `v${curr.versionNumber} passed QC — the editor has been notified.`
          : `v${curr.versionNumber} sent back for corrections — the editor has your notes.`,
      })
      setRejectOpen(false)
      setNotes('')
      load()
      onQueueChanged()
    } catch (err) {
      toast({
        title: decision === 'APPROVED' ? 'Approval failed' : 'Rejection failed',
        description: err instanceof Error ? err.message : 'Failed',
        variant: 'destructive',
      })
    } finally {
      setDeciding(false)
    }
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="h-4 w-4 mr-1" />Back to queue</Button>
        <Alert variant="destructive">
          <AlertTitle>Could not open this video</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    )
  }
  if (!data || !deliverable) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        <div className="space-y-4">
          <Skeleton className="h-28" />
          <div className="grid md:grid-cols-2 gap-4"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
          <Skeleton className="h-40" />
        </div>
      </div>
    )
  }

  const overdue = deliverable.deadline && new Date(deliverable.deadline) < new Date()
  const sameSelected = prevId && currId && prevId === currId
  const decidedAlready = curr && curr.reviewStatus !== 'PENDING_INTERNAL'

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onBack} className="lg:hidden -ml-2">
          <ArrowLeft className="h-4 w-4 mr-1" />Queue
        </Button>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-snug">
            Video {String(deliverable.number).padStart(2, '0')} — {deliverable.title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {deliverable.reference} · {deliverable.project.client.name} · {deliverable.project.name}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <StageBadge status={deliverable.status} />
          <PriorityBadge priority={deliverable.priority} />
        </div>
      </div>

      {/* Context */}
      <Card>
        <CardContent className="p-4">
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div><dt className="text-xs text-muted-foreground">Deadline</dt>
              <dd className={cn('font-medium', overdue && 'text-rose-400')}>
                {deliverable.deadline ? `${fmtDate(deliverable.deadline)}${overdue ? ' — overdue' : ''}` : '—'}
              </dd></div>
            <div><dt className="text-xs text-muted-foreground">Platform</dt><dd className="font-medium">{deliverable.targetPlatform ?? '—'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Aspect / duration</dt>
              <dd className="font-medium">{deliverable.aspectRatio ?? '—'}{deliverable.targetDurationSec ? ` · ${deliverable.targetDurationSec}s` : ''}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Revisions</dt>
              <dd className="font-medium">{deliverable.revisionCount}/{deliverable.revisionAllowance}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Editor</dt><dd className="font-medium">{deliverable.editor?.name ?? 'Unassigned'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Videographer</dt><dd className="font-medium">{deliverable.videographer?.name ?? '—'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">QC reviewer</dt><dd className="font-medium">{deliverable.qcReviewer?.name ?? 'Unassigned'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Versions</dt><dd className="font-medium">{versions.length} (current v{deliverable.currentVersionNumber})</dd></div>
          </dl>
          <Separator className="my-4" />
          <Link href={`/app/video/deliverables/${deliverable.id}`} className="text-sm text-primary underline underline-offset-2">
            Open the full deliverable workspace
          </Link>
        </CardContent>
      </Card>

      {/* Script / brief */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4" />Brief &amp; script</CardTitle>
          <CardDescription className="text-xs">
            {data.brief
              ? `Latest brief (v${data.brief.versionNumber}, ${data.brief.approvalStatus.replaceAll('_', ' ').toLowerCase()})`
              : 'No brief recorded for this video yet.'}
          </CardDescription>
        </CardHeader>
        {data.brief?.content ? (
          <CardContent>
            <div className={cn('space-y-4 max-h-72 overflow-y-auto pr-2', SCROLLBAR)}>
              {BRIEF_DISPLAY.filter(f => {
                const val = data.brief?.content?.[f.key]
                return typeof val === 'string' && val.trim().length > 0
              }).map(f => (
                <div key={f.key}>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{f.label}</p>
                  <p className="text-sm whitespace-pre-wrap mt-1">{String(data.brief?.content?.[f.key])}</p>
                </div>
              ))}
              {BRIEF_DISPLAY.every(f => {
                const val = data.brief?.content?.[f.key]
                return !(typeof val === 'string' && val.trim().length > 0)
              }) && <p className="text-sm text-muted-foreground">The recorded brief has no written fields yet.</p>}
            </div>
          </CardContent>
        ) : (
          <CardContent><p className="text-sm text-muted-foreground">The QC checklist (script, hook, shot list) will appear here once a brief is saved.</p></CardContent>
        )}
      </Card>

      {/* Version compare */}
      <div className="grid md:grid-cols-2 gap-4">
        <VersionSlot
          title="Previous version"
          versions={versions}
          value={prevId}
          onChange={setPrevId}
        />
        <VersionSlot
          title="Current version (under review)"
          versions={versions}
          value={currId}
          onChange={setCurrId}
          videoRef={currentVideoRef}
          capture={captureTimecode}
        />
      </div>
      {sameSelected && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>Both slots show the same version — pick two different versions to compare changes.</AlertDescription>
        </Alert>
      )}

      {/* Timestamp feedback */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2"><Clock className="h-4 w-4" />Timestamp feedback</CardTitle>
          <CardDescription className="text-xs">
            {curr ? `Notes on v${curr.versionNumber} — an optional mm:ss timecode pins each note to a moment in the video.` : 'Select a current version first.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={postComment} className="space-y-3">
            <div className="grid sm:grid-cols-[140px_1fr] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="qc-tc">Timecode</Label>
                <Input
                  id="qc-tc"
                  value={timecode}
                  onChange={e => setTimecode(e.target.value)}
                  placeholder="00:07"
                  maxLength={12}
                  disabled={!curr || commentBusy}
                  aria-describedby="qc-tc-hint"
                />
                <p id="qc-tc-hint" className="text-[11px] text-muted-foreground">Optional, mm:ss</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qc-body">Feedback note</Label>
                <Textarea
                  id="qc-body"
                  value={commentBody}
                  onChange={e => setCommentBody(e.target.value)}
                  rows={2}
                  maxLength={4000}
                  placeholder="e.g. Colour grade feels too warm on the interior shots"
                  disabled={!curr || commentBusy}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={!curr || commentBusy || !commentBody.trim()}>
                {commentBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Add note
              </Button>
            </div>
          </form>

          {curr && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                Feedback on v{curr.versionNumber}
              </p>
              {curr.comments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No feedback notes on this version yet.</p>
              ) : (
                <ul className={cn('space-y-2 max-h-72 overflow-y-auto pr-2', SCROLLBAR)}>
                  {curr.comments.map(c => (
                    <li key={c.id} className="border rounded-md px-3 py-2 text-sm">
                      <p>
                        {c.timecode && (
                          <span className="font-mono text-xs font-semibold bg-[#181818] border border-[#292929] text-white rounded px-1.5 py-0.5 mr-2">
                            {fmtTimecode(c.timecode)}
                          </span>
                        )}
                        {c.timecode && <span className="text-muted-foreground mr-1">—</span>}
                        {c.body}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {c.authorName} · {fmtDateTime(c.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* QC decision */}
      {qcCapable && curr && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="h-4 w-4" />QC decision — v{curr.versionNumber}</CardTitle>
            <CardDescription className="text-xs">
              Approving moves the video to QC approved; rejecting returns it to the editor with correction notes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {decidedAlready ? (
              <div className="rounded-md border bg-muted/40 px-4 py-3 text-sm space-y-2">
                <p className="flex items-center gap-2 font-medium">
                  {curr.reviewStatus === 'APPROVED' ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-rose-400" />}
                  v{curr.versionNumber} — {REVIEW_STATUS_LABELS[curr.reviewStatus] ?? curr.reviewStatus}
                  <StatusBadge status={curr.reviewStatus} />
                </p>
                {curr.internalFeedback && (
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium">Reviewer notes:</span> {curr.internalFeedback}
                  </p>
                )}
                {curr.approvedAt && <p className="text-xs text-muted-foreground">Approved {fmtDateTime(curr.approvedAt)}</p>}
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="default" disabled={deciding}>
                      {deciding && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      <CheckCircle2 className="h-4 w-4 mr-2" />Approve v{curr.versionNumber}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Approve v{curr.versionNumber}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        &ldquo;{deliverable.title}&rdquo; passes internal QC and moves to QC approved. The editor is notified automatically.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => decide('APPROVED')}>Approve version</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>

                <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
                  <Button variant="outline" className="text-destructive border-destructive/40 hover:bg-destructive/5" onClick={() => setRejectOpen(true)} disabled={deciding}>
                    <XCircle className="h-4 w-4 mr-2" />Reject v{curr.versionNumber}
                  </Button>
                  <DialogContent className="max-w-lg">
                    <DialogHeader>
                      <DialogTitle>Reject v{curr.versionNumber} with correction notes</DialogTitle>
                      <DialogDescription>
                        The video returns to the editor as corrections — the notes below travel with it. Timestamped notes already added to the version stay visible to the editor.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5">
                      <Label htmlFor="qc-notes">Correction notes (required)</Label>
                      <Textarea
                        id="qc-notes"
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                        rows={4}
                        maxLength={4000}
                        placeholder="What must be fixed before this passes QC…"
                      />
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setRejectOpen(false)} disabled={deciding}>Cancel</Button>
                      <Button
                        variant="destructive"
                        disabled={deciding || !notes.trim()}
                        onClick={() => decide('REJECTED', notes.trim())}
                      >
                        {deciding && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Reject and send corrections
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
