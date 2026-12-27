'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { api, fmtDate, fmtDateTime } from '@/lib/client'
import { StageBadge, STAGE_LABELS, SOCIAL_STATUS_LABELS } from '@/components/pipeline-status'
import { anyRoleCan } from '@/lib/rbac-shared'
import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { useMe } from '@/components/app-shell'
import { toast } from '@/hooks/use-toast'
import {
  MessageSquare, CalendarDays, ChevronLeft, ChevronRight, Clock, Loader2, Send,
  ExternalLink, Link2, CalendarCheck, CircleDot, ListChecks,
} from 'lucide-react'

// ─────────────────────────────────────────────────────────────
// Types (mirror the API responses)
// ─────────────────────────────────────────────────────────────

interface SocialContentRow {
  id: string
  instagramCaption: string | null
  youtubeDescription: string | null
  facebookCaption: string | null
  hashtags: string | null
  cta: string | null
  locationTags: string | null
  mentions: string | null
  thumbnailUrl: string | null
  suggestedPostDate: string | null
  suggestedPostTime: string | null
  campaignName: string | null
  platformNotes: string | null
  status: string
  publishedUrl: string | null
  publishedAt: string | null
  preparedById: string | null
  updatedAt: string
}

interface QueueItem {
  id: string
  reference: string
  number: number
  title: string
  status: string
  priority: string
  deadline: string | null
  targetPlatform: string | null
  aspectRatio: string | null
  revisionCount: number
  revisionAllowance: number
  updatedAt: string
  project: { id: string; name: string; reference: string; client: { id: string; name: string } }
  videoProject: { id: string; periodLabel: string | null }
  socialManager: { id: string; name: string } | null
  socialContent: SocialContentRow | null
  briefTitle: string
  versionsCount: number
  latestVersion: { id: string; versionNumber: number; previewReference: string | null; reviewStatus: string } | null
}

interface VersionLite {
  id: string
  versionNumber: number
  previewReference: string | null
  reviewStatus: string
  approvedAt: string | null
  createdAt: string
}

interface StatusHistoryEntry {
  id: string
  fromStatus: string | null
  toStatus: string
  changedByName: string
  reason: string | null
  createdAt: string
}

interface DetailItem extends QueueItem {
  versions: VersionLite[]
  statusHistory: StatusHistoryEntry[]
}

// ─────────────────────────────────────────────────────────────
// Constants & helpers
// ─────────────────────────────────────────────────────────────

const STAGE_FILTERS = ['QC_APPROVED', 'SOCIAL_PREP', 'CLIENT_REVIEW', 'CLIENT_REVISION', 'CLIENT_APPROVED', 'SCHEDULED', 'PUBLISHED'] as const

/** Manager roles that may act on the social workflow (mirrors the pipeline's MANAGERS set). */
const PIPELINE_MANAGERS = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR']

const SOCIAL_STATUS_STYLES: Record<string, string> = {
  AWAITING_COPY: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
  COPY_IN_PROGRESS: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  READY_CLIENT_REVIEW: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
  CLIENT_APPROVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  SCHEDULED: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
  PUBLISHED: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/35',
  PUBLISHING_ISSUE: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function dayKeyOf(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

function dayKeyFromISO(iso: string): string {
  return dayKeyOf(new Date(iso))
}

function videoLabel(item: { number: number; title: string }): string {
  return `Video ${pad2(item.number)} — ${item.title}`
}

function dateInputValue(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : ''
}

function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback
}

const SCROLLBAR = 'scrollbar-thin [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#333333] [&::-webkit-scrollbar-track]:bg-transparent'

function SocialStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        SOCIAL_STATUS_STYLES[status] ?? 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
        className,
      )}
      title={SOCIAL_STATUS_LABELS[status] ?? status}
    >
      {SOCIAL_STATUS_LABELS[status] ?? status}
    </span>
  )
}

function Field({ htmlFor, label, hint, children, className }: { htmlFor: string; label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// Caption editor (all SocialContent fields + workflow actions)
// ─────────────────────────────────────────────────────────────

const TEXTAREA_KEYS: Array<{ name: keyof SocialContentRow; label: string; placeholder: string; rows: number }> = [
  { name: 'instagramCaption', label: 'Instagram caption', placeholder: 'Caption for the Instagram post or reel…', rows: 5 },
  { name: 'youtubeDescription', label: 'YouTube description', placeholder: 'Long-form description for YouTube…', rows: 5 },
  { name: 'facebookCaption', label: 'Facebook caption', placeholder: 'Caption for the Facebook post…', rows: 5 },
]

const INPUT_KEYS: Array<{ name: keyof SocialContentRow; label: string; placeholder: string }> = [
  { name: 'hashtags', label: 'Hashtags', placeholder: '#food #pizza #asta' },
  { name: 'cta', label: 'Call to action', placeholder: 'Order now / Follow @brand' },
  { name: 'locationTags', label: 'Location tags', placeholder: 'Tagged places' },
  { name: 'mentions', label: 'Mentions', placeholder: '@brand @partner' },
  { name: 'thumbnailUrl', label: 'Thumbnail URL', placeholder: 'https://…' },
  { name: 'campaignName', label: 'Campaign name', placeholder: 'e.g. December launch' },
]

function CaptionEditor({ item, canEdit, onSaved }: { item: QueueItem; canEdit: boolean; onSaved: () => void }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [saving, setSaving] = useState(false)
  const [busyAction, setBusyAction] = useState<'submit' | 'schedule' | 'publish' | null>(null)
  const [when, setWhen] = useState('')
  const [url, setUrl] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [snapshot, setSnapshot] = useState<{
    instagramCaption: string; youtubeDescription: string; facebookCaption: string
    hashtags: string; suggestedPostDate: string; suggestedPostTime: string
  } | null>(null)

  // Detail (versions + recent timeline) for this deliverable.
  const [detail, setDetail] = useState<DetailItem | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  useEffect(() => {
    setDetail(null)
    setDetailError(null)
    let cancelled = false
    api<{ deliverable: DetailItem }>(`/api/video/social/${item.id}`)
      .then(d => { if (!cancelled) setDetail(d.deliverable) })
      .catch(e => { if (!cancelled) setDetailError(errMsg(e, 'Failed to load detail')) })
    return () => { cancelled = true }
  }, [item.id, item.status, item.updatedAt])

  const sc = item.socialContent
  const formKey = `${item.id}:${sc?.updatedAt ?? 'none'}`

  /** Save the current form values via PATCH (creates the row when missing). */
  const persist = useCallback(async (): Promise<boolean> => {
    const form = formRef.current
    if (!form) return false
    const fd = new FormData(form)
    const body: Record<string, string> = {}
    for (const k of [...TEXTAREA_KEYS.map(t => t.name), ...INPUT_KEYS.map(t => t.name), 'platformNotes', 'suggestedPostDate', 'suggestedPostTime']) {
      body[k as string] = String(fd.get(k as string) ?? '')
    }
    setSaving(true)
    try {
      await api(`/api/video/social/${item.id}`, { method: 'PATCH', body })
      onSaved()
      return true
    } catch (e) {
      toast({ title: 'Save failed', description: errMsg(e, 'The social copy could not be saved'), variant: 'destructive' })
      return false
    } finally {
      setSaving(false)
    }
  }, [item.id, onSaved])

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (await persist()) {
      toast({ title: 'Social copy saved', description: `${videoLabel(item)} — ${sc ? SOCIAL_STATUS_LABELS[sc.status] : 'copy in progress'}` })
    }
  }

  function captureSnapshot() {
    const form = formRef.current
    if (!form) return
    const fd = new FormData(form)
    const g = (k: string) => String(fd.get(k) ?? '').trim()
    setSnapshot({
      instagramCaption: g('instagramCaption'),
      youtubeDescription: g('youtubeDescription'),
      facebookCaption: g('facebookCaption'),
      hashtags: g('hashtags'),
      suggestedPostDate: g('suggestedPostDate'),
      suggestedPostTime: g('suggestedPostTime'),
    })
    setReviewOpen(true)
  }

  async function runSubmit() {
    if (!(await persist())) return
    setBusyAction('submit')
    try {
      await api(`/api/video/social/${item.id}`, { method: 'POST', body: { action: 'submit_for_client_review' } })
      toast({ title: 'Sent to client review', description: `${videoLabel(item)} — the project manager coordinates the review with the client.` })
      setReviewOpen(false)
      onSaved()
    } catch (e) {
      toast({ title: 'Could not submit', description: errMsg(e, 'The submission was rejected'), variant: 'destructive' })
    } finally {
      setBusyAction(null)
    }
  }

  async function runSchedule() {
    if (!when) {
      toast({ title: 'Pick a date and time', description: 'Choose the planned publishing date and time first.', variant: 'destructive' })
      return
    }
    setBusyAction('schedule')
    try {
      await api(`/api/video/social/${item.id}`, { method: 'POST', body: { action: 'schedule', when } })
      toast({ title: 'Publishing scheduled', description: `${videoLabel(item)} — planned for ${when.replace('T', ' ')}.` })
      setWhen('')
      onSaved()
    } catch (e) {
      toast({ title: 'Could not schedule', description: errMsg(e, 'The scheduling was rejected'), variant: 'destructive' })
    } finally {
      setBusyAction(null)
    }
  }

  async function runPublish() {
    if (!url.trim()) return
    setBusyAction('publish')
    try {
      await api(`/api/video/social/${item.id}`, { method: 'POST', body: { action: 'publish', url: url.trim() } })
      toast({ title: 'Marked as published', description: `${videoLabel(item)} — published link recorded.` })
      setUrl('')
      onSaved()
    } catch (e) {
      toast({ title: 'Could not record publishing', description: errMsg(e, 'The publish record was rejected'), variant: 'destructive' })
    } finally {
      setBusyAction(null)
    }
  }

  const preview = detail?.versions?.find(v => v.previewReference) ?? detail?.versions?.[0] ?? null

  return (
    <div className="mt-4 space-y-5 border-t pt-4" onClick={e => e.stopPropagation()}>
      {/* ── The copy form — every SocialContent field ── */}
      <form key={formKey} ref={formRef} onSubmit={onSave} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          {TEXTAREA_KEYS.map(f => (
            <Field key={f.name as string} htmlFor={`sc-${item.id}-${f.name as string}`} label={f.label}>
              <Textarea
                id={`sc-${item.id}-${f.name as string}`}
                name={f.name as string}
                rows={f.rows}
                maxLength={4000}
                disabled={!canEdit || saving}
                defaultValue={(sc?.[f.name] as string | null) ?? ''}
                placeholder={f.placeholder}
              />
            </Field>
          ))}
          {INPUT_KEYS.map(f => (
            <Field key={f.name as string} htmlFor={`sc-${item.id}-${f.name as string}`} label={f.label}>
              <Input
                id={`sc-${item.id}-${f.name as string}`}
                name={f.name as string}
                maxLength={4000}
                disabled={!canEdit || saving}
                defaultValue={(sc?.[f.name] as string | null) ?? ''}
                placeholder={f.placeholder}
              />
            </Field>
          ))}
          <Field htmlFor={`sc-${item.id}-suggestedPostDate`} label="Suggested post date" hint="Drives the content calendar below.">
            <Input
              id={`sc-${item.id}-suggestedPostDate`}
              name="suggestedPostDate"
              type="date"
              disabled={!canEdit || saving}
              defaultValue={dateInputValue(sc?.suggestedPostDate)}
            />
          </Field>
          <Field htmlFor={`sc-${item.id}-suggestedPostTime`} label="Suggested post time">
            <Input
              id={`sc-${item.id}-suggestedPostTime`}
              name="suggestedPostTime"
              type="time"
              disabled={!canEdit || saving}
              defaultValue={sc?.suggestedPostTime ?? ''}
            />
          </Field>
          <Field htmlFor={`sc-${item.id}-platformNotes`} label="Platform notes" className="md:col-span-2">
            <Textarea
              id={`sc-${item.id}-platformNotes`}
              name="platformNotes"
              rows={3}
              maxLength={4000}
              disabled={!canEdit || saving}
              defaultValue={sc?.platformNotes ?? ''}
              placeholder="Internal platform-specific notes — cover sizes, first-comment, pinned stories…"
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={!canEdit || saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save social copy
          </Button>
          <p className="text-xs text-muted-foreground">
            {sc ? `Copy status: ${SOCIAL_STATUS_LABELS[sc.status] ?? sc.status}` : 'No copy saved yet — the first save starts the copy.'}
          </p>
          {!canEdit && <p className="text-xs text-muted-foreground">Read-only — the social team and managers prepare the copy.</p>}
        </div>
      </form>

      <Separator />

      {/* ── Workflow actions + activity ── */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Workflow</p>

          {item.status === 'QC_APPROVED' && (
            <div className="rounded-lg border border-dashed p-4">
              <p className="flex items-center gap-2 text-sm font-medium"><CircleDot className="h-4 w-4 text-muted-foreground" />QC approved</p>
              <p className="mt-1 text-xs text-muted-foreground">The video moves to Social Prep next. You can already draft the copy above — it will be waiting when the stage arrives.</p>
            </div>
          )}

          {item.status === 'SOCIAL_PREP' && (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="flex items-center gap-2 text-sm font-medium"><Send className="h-4 w-4 text-muted-foreground" />Submit for client review</p>
              <p className="text-xs text-muted-foreground">
                Sends the video to client review with this social copy — the project manager shares it with the client and records their approval or change request.
                Saving the form first keeps the submitted copy current.
              </p>
              <AlertDialog open={reviewOpen} onOpenChange={setReviewOpen}>
                <Button size="sm" onClick={captureSnapshot} disabled={!canEdit || busyAction !== null}>
                  {busyAction === 'submit' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Submit for client review
                </Button>
                <AlertDialogContent className="max-w-lg">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Send this video to client review?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {videoLabel(item)} · {item.project.client.name}. The client is notified automatically and the video enters Client Review.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-xs">
                    <p className="font-semibold text-foreground">The client will see:</p>
                    <ul className="space-y-1.5 text-muted-foreground">
                      <li className="flex items-start gap-1.5">
                        <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {snapshot && item.latestVersion?.previewReference
                          ? <span>The approved preview (v{item.latestVersion.versionNumber}).</span>
                          : <span>The current video preview{snapshot ? ' (no preview link recorded on the latest version)' : ''}.</span>}
                      </li>
                      {snapshot && (
                        <>
                          <li>Instagram caption: <span className="text-foreground">{snapshot.instagramCaption ? `“${snapshot.instagramCaption.slice(0, 140)}${snapshot.instagramCaption.length > 140 ? '…' : ''}”` : 'not written'}</span></li>
                          <li>YouTube description: <span className="text-foreground">{snapshot.youtubeDescription ? `${snapshot.youtubeDescription.slice(0, 100)}${snapshot.youtubeDescription.length > 100 ? '…' : ''}` : 'not written'}</span></li>
                          <li>Facebook caption: <span className="text-foreground">{snapshot.facebookCaption ? `${snapshot.facebookCaption.slice(0, 100)}${snapshot.facebookCaption.length > 100 ? '…' : ''}` : 'not written'}</span></li>
                          <li>Hashtags: <span className="text-foreground">{snapshot.hashtags || '—'}</span></li>
                          <li>Suggested posting: <span className="text-foreground">{snapshot.suggestedPostDate || '—'}{snapshot.suggestedPostTime ? ` · ${snapshot.suggestedPostTime}` : ''}</span></li>
                        </>
                      )}
                    </ul>
                  </div>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={runSubmit} disabled={busyAction === 'submit'}>
                      {busyAction === 'submit' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Send for review
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}

          {item.status === 'CLIENT_REVIEW' && (
            <div className="rounded-lg border border-dashed p-4">
              <p className="flex items-center gap-2 text-sm font-medium"><Clock className="h-4 w-4 text-muted-foreground" />With the client</p>
              <p className="mt-1 text-xs text-muted-foreground">Awaiting the client&rsquo;s decision (recorded by the project manager). When the client approves, the video becomes available for scheduling below.</p>
            </div>
          )}

          {item.status === 'CLIENT_REVISION' && (
            <div className="rounded-lg border border-dashed p-4">
              <p className="flex items-center gap-2 text-sm font-medium"><Clock className="h-4 w-4 text-muted-foreground" />Client revision requested</p>
              <p className="mt-1 text-xs text-muted-foreground">A manager routes the video back into the pipeline. The copy here can be revised meanwhile and resubmitted when the video returns to Social Prep.</p>
            </div>
          )}

          {item.status === 'CLIENT_APPROVED' && (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="flex items-center gap-2 text-sm font-medium"><CalendarCheck className="h-4 w-4 text-muted-foreground" />Schedule publishing</p>
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[220px] flex-1">
                  <Label htmlFor={`when-${item.id}`} className="text-xs text-muted-foreground">Planned date and time</Label>
                  <Input
                    id={`when-${item.id}`}
                    type="datetime-local"
                    value={when}
                    onChange={e => setWhen(e.target.value)}
                    disabled={!canEdit || busyAction !== null}
                    aria-label="Planned publishing date and time"
                  />
                </div>
                <Button size="sm" onClick={runSchedule} disabled={!canEdit || !when || busyAction !== null}>
                  {busyAction === 'schedule' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Schedule
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Marks the video as Scheduled with this planned time — it lands on the content calendar. Publishing itself stays manual.</p>
            </div>
          )}

          {item.status === 'SCHEDULED' && (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="flex items-center gap-2 text-sm font-medium"><CalendarCheck className="h-4 w-4 text-muted-foreground" />Record publishing</p>
              <p className="text-xs text-muted-foreground">
                Planned for{' '}
                <span className="font-medium text-foreground">
                  {sc?.suggestedPostDate ? fmtDate(sc.suggestedPostDate) : '—'}{sc?.suggestedPostTime ? ` · ${sc.suggestedPostTime}` : ''}
                </span>.
                No automatic platform integration — publish on the platform, then record the live link here.
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[240px] flex-1">
                  <Label htmlFor={`url-${item.id}`} className="text-xs text-muted-foreground">Published link</Label>
                  <Input
                    id={`url-${item.id}`}
                    type="url"
                    placeholder="https://www.instagram.com/reel/…"
                    value={url}
                    onChange={e => setUrl(e.target.value)}
                    disabled={!canEdit || busyAction !== null}
                    aria-label="Published URL"
                  />
                </div>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="sm" disabled={!canEdit || !url.trim() || busyAction !== null}>
                      {busyAction === 'publish' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Mark published
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="max-w-md">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Mark this video as published?</AlertDialogTitle>
                      <AlertDialogDescription>
                        {videoLabel(item)} moves from Scheduled to Published and the link below is recorded as the live post. This is a manual record — nothing is posted automatically on your behalf.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <p className="break-all rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">{url.trim()}</p>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={runPublish} disabled={busyAction === 'publish'}>
                        {busyAction === 'publish' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Record as published
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          )}

          {item.status === 'PUBLISHED' && (
            <div className="space-y-2 rounded-lg border p-4">
              <p className="flex items-center gap-2 text-sm font-medium"><CalendarCheck className="h-4 w-4 text-muted-foreground" />Published</p>
              {sc?.publishedUrl ? (
                <a href={sc.publishedUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 break-all text-sm font-medium underline underline-offset-2">
                  {sc.publishedUrl}<ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              ) : (
                <p className="text-sm text-muted-foreground">No published link recorded.</p>
              )}
              <p className="text-xs text-muted-foreground">{sc?.publishedAt ? `Recorded ${fmtDateTime(sc.publishedAt)}` : ''}</p>
            </div>
          )}
        </div>

        {/* ── Activity / preview ── */}
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Preview &amp; recent activity</p>
          {detailError && <p className="text-xs text-muted-foreground">{detailError}</p>}
          {!detail && !detailError && (
            <div className="space-y-2">
              <Skeleton className="h-9 w-40" />
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-6" />)}
            </div>
          )}
          {detail && (
            <>
              {preview?.previewReference ? (
                <a
                  href={preview.previewReference}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
                >
                  <ExternalLink className="h-3.5 w-3.5" />Preview v{preview.versionNumber}
                </a>
              ) : (
                <p className="text-xs text-muted-foreground">No preview link on the latest version.</p>
              )}
              <ul className="space-y-2">
                {detail.statusHistory.slice(0, 8).map(h => (
                  <li key={h.id} className="flex gap-2 text-xs">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#525252]" aria-hidden />
                    <div className="min-w-0">
                      <p className="font-medium">{STAGE_LABELS[h.toStatus] ?? h.toStatus} · {fmtDateTime(h.createdAt)}</p>
                      <p className="text-muted-foreground">{h.changedByName}{h.reason ? ` — ${h.reason}` : ''}</p>
                    </div>
                  </li>
                ))}
                {detail.statusHistory.length === 0 && <li className="text-xs text-muted-foreground">No recorded transitions yet.</li>}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// Queue card
// ─────────────────────────────────────────────────────────────

function QueueCard({ item, selected, onSelect, canEdit, onSaved }: {
  item: QueueItem
  selected: boolean
  onSelect: (id: string) => void
  canEdit: boolean
  onSaved: () => void
}) {
  return (
    <Card id={`queue-card-${item.id}`} className={cn('transition-colors', selected ? 'border-primary/50' : 'hover:border-primary/40')}>
      <CardContent className="p-4">
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={() => onSelect(item.id)}
            aria-expanded={selected}
            aria-label={`${videoLabel(item)} for ${item.project.client.name} — open caption editor`}
            className="min-w-0 flex-1 text-left"
          >
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold">{videoLabel(item)}</p>
              <StageBadge status={item.status} />
              <SocialStatusBadge status={item.socialContent?.status ?? 'AWAITING_COPY'} />
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              <span>{item.project.client.name} · {item.project.name}</span>
              {item.videoProject.periodLabel && <span>· {item.videoProject.periodLabel}</span>}
              <span>· social: {item.socialManager?.name ?? 'unassigned'}</span>
              {item.briefTitle && item.briefTitle !== item.title && <span className="hidden sm:inline">· brief: {item.briefTitle}</span>}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
              {item.deadline && (
                <span className={cn('flex items-center gap-1', new Date(item.deadline) < new Date() && item.status !== 'PUBLISHED' ? 'text-rose-400' : '')}>
                  <Clock className="h-3 w-3" />deadline {fmtDate(item.deadline)}
                </span>
              )}
              {item.socialContent?.suggestedPostDate && (
                <span className="flex items-center gap-1">
                  <CalendarDays className="h-3 w-3" />suggested {fmtDate(item.socialContent.suggestedPostDate)}{item.socialContent.suggestedPostTime ? ` · ${item.socialContent.suggestedPostTime}` : ''}
                </span>
              )}
              {item.targetPlatform && <span>{item.targetPlatform}{item.aspectRatio ? ` · ${item.aspectRatio}` : ''}</span>}
              {item.versionsCount > 0 && <span>v{item.latestVersion?.versionNumber ?? item.versionsCount} of {item.versionsCount}</span>}
            </p>
          </button>
          <Link href={`/app/video/deliverables/${item.id}`} aria-label={`Open deliverable workspace for ${item.title}`} title="Open deliverable workspace">
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-muted-foreground" aria-hidden tabIndex={-1}>
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
        {selected && <CaptionEditor item={item} canEdit={canEdit} onSaved={onSaved} />}
      </CardContent>
    </Card>
  )
}

// ─────────────────────────────────────────────────────────────
// Content calendar (month / week / day)
// ─────────────────────────────────────────────────────────────

function CalendarChip({ item, onPick }: { item: QueueItem; onPick: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(item.id)}
      title={`${videoLabel(item)} · ${item.project.client.name}`}
      className="w-full truncate rounded-sm border border-[#292929] bg-[#181818] px-1.5 py-1 text-left text-[11px] leading-tight text-[#D4D4D4] transition-colors hover:bg-[#242424] hover:text-white"
    >
      <span className="font-semibold">V{pad2(item.number)}</span>
      {item.socialContent?.suggestedPostTime && <span className="ml-1 text-[#737373]">{item.socialContent.suggestedPostTime}</span>}
      <span className="ml-1">{item.title}</span>
    </button>
  )
}

function CalendarItemRow({ item, onPick }: { item: QueueItem; onPick: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(item.id)}
      className="w-full rounded-md border border-[#292929] bg-[#161616] p-2.5 text-left transition-colors hover:border-[#404040] hover:bg-[#1c1c1c]"
    >
      <p className="text-sm font-semibold">{videoLabel(item)}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {item.project.client.name}
        {item.socialContent?.suggestedPostTime ? ` · ${item.socialContent.suggestedPostTime}` : ''}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <StageBadge status={item.status} compact />
        <SocialStatusBadge status={item.socialContent?.status ?? 'AWAITING_COPY'} />
      </div>
    </button>
  )
}

function CalendarSection({ items, onPick }: { items: QueueItem[]; onPick: (id: string) => void }) {
  const [view, setView] = useState<'month' | 'week' | 'day'>('month')
  const [anchor, setAnchor] = useState(() => new Date())

  const byDay = useMemo(() => {
    const map = new Map<string, QueueItem[]>()
    for (const it of items) {
      const iso = it.socialContent?.suggestedPostDate
      if (!iso) continue
      const key = dayKeyFromISO(iso)
      const arr = map.get(key) ?? []
      arr.push(it)
      map.set(key, arr)
    }
    return map
  }, [items])

  const todayKey = dayKeyOf(new Date())

  function step(dir: 1 | -1) {
    const next = new Date(anchor)
    if (view === 'month') next.setUTCMonth(next.getUTCMonth() + dir)
    else if (view === 'week') next.setUTCDate(next.getUTCDate() + dir * 7)
    else next.setUTCDate(next.getUTCDate() + dir)
    setAnchor(next)
  }

  function itemsOn(date: Date): QueueItem[] {
    return byDay.get(dayKeyOf(date)) ?? []
  }

  const heading =
    view === 'month'
      ? anchor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
      : view === 'week'
        ? (() => {
            const start = new Date(anchor)
            start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7)
            const end = new Date(start)
            end.setUTCDate(end.getUTCDate() + 6)
            const sameMonth = start.getUTCMonth() === end.getUTCMonth()
            return `${start.getUTCDate()} ${sameMonth ? '' : start.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })} – ${end.getUTCDate()} ${end.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`
          })()
        : anchor.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

  const monthCells = useMemo(() => {
    if (view !== 'month') return []
    const first = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1))
    const offset = (first.getUTCDay() + 6) % 7 // Monday-start grid
    const start = new Date(first)
    start.setUTCDate(first.getUTCDate() - offset)
    return [...Array(42)].map((_, i) => {
      const c = new Date(start)
      c.setUTCDate(start.getUTCDate() + i)
      return c
    })
  }, [view, anchor])

  const weekCells = useMemo(() => {
    if (view !== 'week') return []
    const start = new Date(anchor)
    start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7)
    return [...Array(7)].map((_, i) => {
      const c = new Date(start)
      c.setUTCDate(start.getUTCDate() + i)
      return c
    })
  }, [view, anchor])

  const dayItems = view === 'day' ? itemsOn(anchor) : []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={view} onValueChange={v => setView(v as 'month' | 'week' | 'day')}>
          <SelectTrigger className="w-32" aria-label="Calendar view"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="month">Month</SelectItem>
            <SelectItem value="week">Week</SelectItem>
            <SelectItem value="day">Day</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => step(-1)} aria-label="Previous period"><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => setAnchor(new Date())}>Today</Button>
          <Button variant="outline" size="sm" onClick={() => step(1)} aria-label="Next period"><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <p className="mr-auto text-sm font-semibold">{heading}</p>
        <p className="text-xs text-muted-foreground">{items.length} planned {items.length === 1 ? 'post' : 'posts'} with suggested dates</p>
      </div>

      {view === 'day' && (
        <div className="space-y-2">
          <Input
            type="date"
            value={dayKeyOf(anchor)}
            onChange={e => { if (e.target.value) setAnchor(new Date(`${e.target.value}T00:00:00Z`)) }}
            className="w-44"
            aria-label="Pick a day"
          />
          {dayItems.length === 0 ? (
            <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">Nothing planned for this day.</CardContent></Card>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {dayItems.map(it => <CalendarItemRow key={it.id} item={it} onPick={onPick} />)}
            </div>
          )}
        </div>
      )}

      {view === 'week' && (
        <div className="overflow-x-auto">
          <div className="grid min-w-[640px] grid-cols-7 gap-1.5">
            {weekCells.map(c => {
              const day = itemsOn(c)
              return (
                <div key={c.toISOString()} className={cn('rounded-md border p-2 min-h-32', (c.getUTCDay() === 0 || c.getUTCDay() === 6) && 'bg-muted/40')}>
                  <p className={cn('mb-1.5 text-xs font-semibold', dayKeyOf(c) === todayKey ? 'text-primary' : 'text-muted-foreground')}>
                    {WEEKDAYS[(c.getUTCDay() + 6) % 7]} {c.getUTCDate()}
                  </p>
                  <div className="space-y-1">
                    {day.map(it => <CalendarChip key={it.id} item={it} onPick={onPick} />)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {view === 'month' && (
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAYS.map(w => (
                <p key={w} className="pb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" aria-hidden>{w}</p>
              ))}
              {monthCells.map(c => {
                const inMonth = c.getUTCMonth() === anchor.getUTCMonth()
                const isToday = dayKeyOf(c) === todayKey
                const day = itemsOn(c)
                return (
                  <div
                    key={c.toISOString()}
                    className={cn(
                      'min-h-[88px] rounded-md border p-1',
                      !inMonth && 'bg-muted/30',
                      (c.getUTCDay() === 0 || c.getUTCDay() === 6) && inMonth && 'bg-muted/40',
                      isToday && 'border-primary/60',
                    )}
                  >
                    <p className={cn('mb-1 text-[11px]', inMonth ? 'text-muted-foreground' : 'text-muted-foreground/50', isToday && 'font-bold text-primary')}>
                      {c.getUTCDate()}
                    </p>
                    <div className={cn('space-y-1 overflow-y-auto', day.length > 3 && 'max-h-20', SCROLLBAR)}>
                      {day.map(it => <CalendarChip key={it.id} item={it} onPick={onPick} />)}
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {items.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            <CalendarDays className="mx-auto mb-2 h-8 w-8 opacity-30" />
            <p className="font-medium text-foreground">No planned posts yet</p>
            <p className="mt-1">Set a suggested post date in a caption editor and the video lands on this calendar.</p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// The workspace page
// ─────────────────────────────────────────────────────────────

export default function SocialWorkspacePage() {
  const { me } = useMe()
  const [queue, setQueue] = useState<QueueItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState('queue')
  const [statusFilter, setStatusFilter] = useState('all')
  const [q, setQ] = useState('')

  const canEdit = useMemo(() => {
    if (!me) return false
    const roles = me.roles && me.roles.length > 0 ? me.roles : [me.role]
    return anyRoleCan(roles, 'social.manage') || roles.some(r => PIPELINE_MANAGERS.includes(r))
  }, [me])

  const load = useCallback(() => {
    api<{ queue: QueueItem[] }>('/api/video/social')
      .then(d => { setQueue(d.queue); setError(null) })
      .catch(e => setError(errMsg(e, 'Failed to load the social queue')))
  }, [])
  useEffect(() => { load() }, [load])

  function pickFromCalendar(id: string) {
    setSelectedId(id)
    setTab('queue')
    requestAnimationFrame(() => {
      document.getElementById(`queue-card-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }

  function toggleSelect(id: string) {
    setSelectedId(prev => (prev === id ? null : id))
  }

  const filtered = useMemo(() => {
    if (!queue) return null
    const needle = q.trim().toLowerCase()
    return queue.filter(i => {
      if (statusFilter !== 'all' && i.status !== statusFilter) return false
      if (!needle) return true
      return (
        i.title.toLowerCase().includes(needle) ||
        i.reference.toLowerCase().includes(needle) ||
        i.project.client.name.toLowerCase().includes(needle) ||
        (i.socialContent?.campaignName ?? '').toLowerCase().includes(needle)
      )
    })
  }, [queue, statusFilter, q])

  const summary = useMemo(() => {
    if (!queue) return null
    const groups: Array<{ label: string; count: number; stages: string[] }> = [
      { label: 'to prepare', stages: ['QC_APPROVED', 'SOCIAL_PREP'] },
      { label: 'in client review', stages: ['CLIENT_REVIEW', 'CLIENT_REVISION'] },
      { label: 'approved', stages: ['CLIENT_APPROVED'] },
      { label: 'scheduled', stages: ['SCHEDULED'] },
      { label: 'published', stages: ['PUBLISHED'] },
    ].map(g => ({ ...g, count: queue.filter(i => g.stages.includes(i.status)).length }))
    return groups.filter(g => g.count > 0)
  }, [queue])

  const planned = useMemo(() => (queue ?? []).filter(i => i.socialContent?.suggestedPostDate), [queue])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><MessageSquare className="h-6 w-6 text-primary" />Social workspace</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Captions, hashtags and posting plans for every QC-approved video — from social prep through client review to manual publishing.
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          No automatic platform integration — publishing happens on the platforms and is recorded here.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-wrap items-center gap-3">
          <TabsList>
            <TabsTrigger value="queue" className="gap-1.5"><ListChecks className="h-3.5 w-3.5" />Queue{queue && ` (${queue.length})`}</TabsTrigger>
            <TabsTrigger value="calendar" className="gap-1.5"><CalendarDays className="h-3.5 w-3.5" />Calendar{queue && ` (${planned.length})`}</TabsTrigger>
          </TabsList>
          {summary && summary.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {summary.map(g => (
                <span key={g.label} className="rounded-full border bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                  {g.count} {g.label}
                </span>
              ))}
            </div>
          )}
        </div>

        <TabsContent value="queue" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-52" aria-label="Filter by stage"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All queue stages</SelectItem>
                {STAGE_FILTERS.map(s => <SelectItem key={s} value={s}>{STAGE_LABELS[s] ?? s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Search client, video, campaign…"
              className="w-64"
              aria-label="Search the social queue"
            />
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertTitle>Failed to load the social queue</AlertTitle>
              <AlertDescription className="flex items-center gap-2">{error}<Button variant="outline" size="sm" onClick={load}>Retry</Button></AlertDescription>
            </Alert>
          )}
          {!error && !queue && (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
          )}

          {filtered && (
            filtered.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  <MessageSquare className="mx-auto mb-3 h-10 w-10 opacity-30" />
                  <p className="font-medium text-foreground">{queue && queue.length > 0 ? 'No videos match the filters' : 'The social queue is empty'}</p>
                  <p className="mt-1 text-sm">Videos appear here once QC approves them — from Social Prep through to publishing.</p>
                </CardContent>
              </Card>
            ) : (
              <div className={cn('space-y-2', filtered.length > 6 && cn('max-h-[calc(100vh-22rem)] overflow-y-auto pr-1', SCROLLBAR))}>
                {filtered.map(item => (
                  <QueueCard
                    key={item.id}
                    item={item}
                    selected={selectedId === item.id}
                    onSelect={toggleSelect}
                    canEdit={canEdit}
                    onSaved={load}
                  />
                ))}
              </div>
            )
          )}
        </TabsContent>

        <TabsContent value="calendar" className="mt-4">
          <CalendarSection items={planned} onPick={pickFromCalendar} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
