'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { api, fmtDate } from '@/lib/client'
import { StageBadge, STAGE_ORDER, STAGE_LABELS } from '@/components/pipeline-status'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Clapperboard, Film, AlertTriangle, CheckCircle2, Clock, Eye, Plus, ListVideo, ArrowRight,
  CameraOff, Scissors, CalendarRange,
} from 'lucide-react'

interface Dash {
  totals: { contracted: number; delivered: number; cancelled: number; remaining: number; overdue: number; completion: number | null; activeProjects: number; awaitingInternalReview: number; awaitingClientReview: number }
  stageCounts: Record<string, number>
  upcomingShoots: Array<{ id: string; title: string; date: string; startTime: string; endTime: string; status: string; project: { id: string; name: string; reference: string } }>
  recentDeliverables: Array<{ id: string; reference: string; title: string; status: string; deadline: string | null; project: { name: string; reference: string } }>
  planProgress: Array<{
    id: string; projectId: string; projectName: string; projectReference: string; client: string
    periodLabel: string | null; periodStart: string | null
    agreed: number; total: number; done: number; inProduction: number; awaitingClient: number; cancelled: number
  }>
  missingFootage: Array<{ id: string; title: string; reference: string; status: string; updatedAt: string; deadline: string | null; projectName: string; clientName: string }>
  overdueEdits: Array<{ id: string; title: string; reference: string; status: string; deadline: string | null; editorName: string | null; projectName: string; clientName: string }>
}

const DAY_MS = 86400000

function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS))
}

export default function VideoDashboardPage() {
  const [data, setData] = useState<Dash | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { api<Dash>('/api/video/dashboard').then(setData).catch(e => setError(e.message)) }, [])

  if (error) return <Alert variant="destructive"><AlertTitle>Failed to load video dashboard</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>
  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-96" />
        </div>
      </div>
    )
  }

  const t = data.totals
  const stages = [...STAGE_ORDER, 'CANCELLED'] as const
  const maxStage = Math.max(1, ...stages.map(s => data.stageCounts[s] ?? 0))
  // "In production" mirrors the founder dashboard: stages idea to social prep
  // (client review / revision are reported separately as "awaiting review").
  const prodStages = STAGE_ORDER.slice(0, STAGE_ORDER.indexOf('SOCIAL_PREP') + 1)
  const inProduction = prodStages.reduce((sum, s) => sum + (data.stageCounts[s] ?? 0), 0)

  const cards = [
    { label: 'Contracted videos', value: t.contracted, icon: ListVideo, hint: `${t.cancelled} cancelled` },
    { label: 'Delivered', value: t.delivered, icon: CheckCircle2, hint: t.completion !== null ? `${t.completion}% complete` : 'No contracted videos yet' },
    { label: 'In production', value: inProduction, icon: Clock, hint: `${t.overdue} overdue` },
    { label: 'Awaiting review', value: t.awaitingInternalReview + t.awaitingClientReview, icon: Eye, hint: `${t.awaitingInternalReview} internal · ${t.awaitingClientReview} client` },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Clapperboard className="h-6 w-6 text-primary" /> Video Production</h1>
          <p className="text-muted-foreground text-sm">Live production pipeline across all active video projects.</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline"><Link href="/app/video/shoots">Shoot calendar</Link></Button>
          <Button asChild><Link href="/app/video/projects">Video projects <Plus className="h-4 w-4 ml-1" /></Link></Button>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {cards.map(c => (
          <Card key={c.label}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{c.label}</span>
                <c.icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="text-3xl font-bold mt-1 tabular-nums">{c.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{c.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {t.overdue > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>{t.overdue} deliverable{t.overdue > 1 ? 's' : ''} past deadline</AlertTitle>
          <AlertDescription>
            <Link href="/app/video/deliverables" className="underline">Open deliverables tracker</Link> to review blockers and next steps.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Pipeline funnel — every stage, clickable through to the filtered tracker */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Production pipeline</CardTitle>
            <CardDescription>Click a stage to open the deliverables tracker filtered to it. Each video counts once, in its current stage.</CardDescription>
          </CardHeader>
          <CardContent>
            {t.contracted === 0 ? (
              <div className="py-10 text-center text-muted-foreground">
                <Film className="h-10 w-10 mx-auto mb-3 opacity-30" />
                <p className="text-sm">No videos in production yet.</p>
                <Button size="sm" variant="outline" className="mt-4" asChild><Link href="/app/video/projects">Create a video project</Link></Button>
              </div>
            ) : (
              <div className="space-y-1">
                {stages.map((stage, idx) => {
                  const count = data.stageCounts[stage] ?? 0
                  const isCancelled = stage === 'CANCELLED'
                  return (
                    <Link
                      key={stage}
                      href={`/app/video/deliverables?status=${stage}`}
                      className="flex flex-col gap-1.5 rounded-md px-2 py-1.5 hover:bg-[#1c1c1c] sm:flex-row sm:items-center sm:gap-3 transition-colors"
                      aria-label={`${STAGE_LABELS[stage]}: ${count} videos`}
                    >
                      <span className="w-44 shrink-0 flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground tabular-nums w-5">{isCancelled ? '—' : String(idx + 1).padStart(2, '0')}</span>
                        <StageBadge status={stage} compact />
                      </span>
                      <div className="flex-1 flex items-center gap-3">
                        <div className="flex-1 h-2 rounded-full bg-[#202020] overflow-hidden" role="presentation">
                          <div
                            className={`h-full rounded-full ${isCancelled ? 'bg-[#525252]' : 'bg-white'}`}
                            style={{ width: `${Math.max(count > 0 ? 4 : 0, (count / maxStage) * 100)}%` }}
                          />
                        </div>
                        <span className="w-8 text-right text-sm font-semibold tabular-nums">{count}</span>
                      </div>
                    </Link>
                  )
                })}
                <div className="pt-3 border-t mt-2 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Overall completion (delivered / contracted)</span>
                  <span className="font-bold">{t.completion !== null ? `${t.completion}%` : '—'}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base">Upcoming shoots</CardTitle>
              <Button variant="ghost" size="sm" asChild><Link href="/app/video/shoots">All</Link></Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.upcomingShoots.length === 0 ? <p className="text-sm text-muted-foreground py-4 text-center">No shoots in the next 14 days.</p> :
                data.upcomingShoots.map(s => (
                  <Link key={s.id} href={`/app/video/shoots/${s.id}`} className="block rounded-md border px-3 py-2 hover:border-primary/40">
                    <p className="text-sm font-medium truncate">{s.title}</p>
                    <p className="text-xs text-muted-foreground">{fmtDate(s.date)} · {s.startTime}–{s.endTime} · {s.project.name}</p>
                  </Link>
                ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2"><CameraOff className="h-4 w-4 text-muted-foreground" /> Missing footage</CardTitle>
              {data.missingFootage.length > 0 && <Badge variant="outline" className="bg-amber-500/15 text-amber-300 border-amber-500/25">{data.missingFootage.length}</Badge>}
            </CardHeader>
            <CardContent className="space-y-2">
              {data.missingFootage.length === 0 ? <p className="text-sm text-muted-foreground py-4 text-center">Nothing stuck — every shot or upload is fresh.</p> :
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {data.missingFootage.map(d => (
                    <Link key={d.id} href={`/app/video/deliverables/${d.id}`} className="flex items-center gap-2 rounded-md border border-amber-500/25 bg-amber-500/10 px-3 py-2 hover:border-amber-500/45 transition-colors">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate text-white">{d.title}</p>
                        <p className="text-xs text-[#A3A3A3] truncate">{d.projectName} · {d.clientName}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <StageBadge status={d.status} compact />
                        <p className="text-xs text-amber-300 mt-0.5 tabular-nums">{daysSince(d.updatedAt)}d stale</p>
                      </div>
                    </Link>
                  ))}
                </div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2"><Scissors className="h-4 w-4 text-muted-foreground" /> Overdue edits</CardTitle>
              {data.overdueEdits.length > 0 && <Badge variant="outline" className="bg-rose-500/15 text-rose-300 border-rose-500/25">{data.overdueEdits.length}</Badge>}
            </CardHeader>
            <CardContent className="space-y-2">
              {data.overdueEdits.length === 0 ? <p className="text-sm text-muted-foreground py-4 text-center">No edits past deadline.</p> :
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {data.overdueEdits.map(d => (
                    <Link key={d.id} href={`/app/video/deliverables/${d.id}`} className="flex items-center gap-2 rounded-md border border-rose-500/25 bg-rose-500/10 px-3 py-2 hover:border-rose-500/45 transition-colors">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate text-white">{d.title}</p>
                        <p className="text-xs text-[#A3A3A3] truncate">{d.projectName} · {d.editorName ?? 'unassigned editor'}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <StageBadge status={d.status} compact />
                        {d.deadline && <p className="text-xs text-rose-300 mt-0.5 tabular-nums">{daysSince(d.deadline)}d late</p>}
                      </div>
                    </Link>
                  ))}
                </div>}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Per-monthly-plan progress */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2"><CalendarRange className="h-4 w-4 text-muted-foreground" /> Monthly plan progress</CardTitle>
            <CardDescription>Videos delivered versus the agreed count for every active plan.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild><Link href="/app/video/projects">Plans <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link></Button>
        </CardHeader>
        <CardContent>
          {data.planProgress.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No active monthly plans yet.</p>
          ) : (
            <div className="space-y-4">
              {data.planProgress.map(p => {
                const pct = p.agreed > 0 ? Math.min(100, Math.round((p.done / p.agreed) * 100)) : 0
                return (
                  <Link key={p.id} href={`/app/projects/${p.projectId}`} className="block rounded-lg border p-4 hover:border-primary/40 transition-colors">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{p.periodLabel ?? 'Monthly plan'} · {p.projectName}</p>
                        <p className="text-xs text-muted-foreground truncate">{p.client} · {p.projectReference}</p>
                      </div>
                      <p className="text-sm font-semibold tabular-nums whitespace-nowrap">{p.done}/{p.agreed} done</p>
                    </div>
                    <Progress value={pct} className="h-2" aria-label={`${p.done} of ${p.agreed} videos done`} />
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-muted-foreground">
                      <span className="tabular-nums">{p.inProduction} in production</span>
                      <span className="tabular-nums">{p.awaitingClient} awaiting client</span>
                      {p.cancelled > 0 && <span className="tabular-nums">{p.cancelled} cancelled</span>}
                      <span className="tabular-nums">{p.total} created</span>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Latest activity */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">Latest activity</CardTitle>
          <Button variant="ghost" size="sm" asChild><Link href="/app/video/deliverables">Tracker</Link></Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.recentDeliverables.length === 0 ? <p className="text-sm text-muted-foreground py-4 text-center">No activity yet.</p> :
            data.recentDeliverables.slice(0, 6).map(d => (
              <Link key={d.id} href={`/app/video/deliverables/${d.id}`} className="flex items-center gap-2 rounded-md border px-3 py-2 hover:border-primary/40">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{d.title}</p>
                  <p className="text-xs text-muted-foreground">{d.project.name}{d.deadline ? ` · due ${fmtDate(d.deadline)}` : ''}</p>
                </div>
                <StageBadge status={d.status} compact />
              </Link>
            ))}
        </CardContent>
      </Card>
    </div>
  )
}
