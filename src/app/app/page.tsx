'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { api, fmtDate, fmtDateTime, fmtMoney } from '@/lib/client'
import { useMe } from '@/components/app-shell'
import { isGlobalReader, anyRoleCan } from '@/lib/rbac-shared'
import { StatusBadge, PriorityBadge } from '@/components/status-badge'
import { StageBadge } from '@/components/pipeline-status'
import { SlaRadarCard } from '@/components/sla-radar-card'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Users, Briefcase, Clapperboard, MonitorSmartphone, ListChecks, Wallet, CalendarDays, ArrowRight,
  AlertTriangle, Film, Eye, CheckCircle2, Receipt, Repeat, Building2, ScrollText, GitBranch, Sparkles, type LucideIcon,
} from 'lucide-react'

interface OverviewData {
  projects: Array<{ id: string; name: string; reference: string; serviceType: string; status: string; priority: string; targetDate: string | null; client: { name: string }; _count: { tasks: number; deliverables: number; shoots: number } }>
  tasks: Array<{ id: string; title: string; status: string; priority: string; dueDate: string | null; project: { name: string } | null; assignee: { name: string } | null }>
  upcomingShoots: Array<{ id: string; title: string; date: string; startTime: string; endTime: string; status: string; project: { name: string } }>
  upcomingMeetings: Array<{ id: string; title: string; startAt: string; client: { name: string } | null }>
  counts: { activeProjects: number; activeClients: number; openTasks: number; invoicesOutstanding: number | null; myTasks: number }
  videoStats: {
    activeMonthlyPlans: number
    videosInProduction: number
    videosAwaitingClient: number
    videosDeliveredMonth: number
    overdueVideos: number
  }
  finance: { monthlyRevenue: number; outstandingPayments: number; activeRetainers: number } | null
  departmentBreakdown: Array<{ department: string; employeeCount: number; openWork: number }> | null
  recentActivity: Array<{
    id: string
    fromStatus: string | null
    toStatus: string
    changedByName: string
    reason: string | null
    createdAt: string
    deliverable: { id: string; title: string; reference: string; number: number; projectId: string; projectName: string }
  }>
}

interface AuditEntry {
  id: string
  actorName: string
  action: string
  summary: string
  createdAt: string
}

interface FeedItem {
  id: string
  kind: 'pipeline' | 'audit'
  when: string
  title: string
  detail: string | null
  href: string | null
  stage: string | null
}

interface StatCard {
  label: string
  value: string
  icon: LucideIcon
  href: string
  hint: string
  danger?: boolean
}

export default function OverviewPage() {
  const { me } = useMe()
  const [data, setData] = useState<OverviewData | null>(null)
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<OverviewData>('/api/overview').then(setData).catch(e => setError(e.message))
  }, [])

  const roles = me?.roles?.length ? me.roles : me?.role ? [me.role] : []
  const globalReader = roles.some(r => isGlobalReader(r))
  // Revenue cards on the overview are leadership-only (finance team manages records in the Finance module)
  const financeReader = roles.includes('OWNER') || roles.includes('AGENCY_ADMIN')
  // Audit entries embed money summaries (invoice/payment amounts) — founder only.
  const auditAllowed = roles.includes('OWNER') || roles.includes('AGENCY_ADMIN')

  // Founder only: the audit trail joins the pipeline feed.
  useEffect(() => {
    if (!auditAllowed) return
    api<{ logs: AuditEntry[] }>('/api/audit?pageSize=15')
      .then(d => setAuditLogs(d.logs))
      .catch(() => setAuditLogs([])) // 403 for other roles — pipeline feed still renders
  }, [auditAllowed])

  if (error) return <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>
  if (!data || !me) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  const v = data.videoStats
  const f = data.finance
  const cards: StatCard[] = [
    { label: 'Active clients', value: String(data.counts.activeClients), icon: Users, href: '/app/clients', hint: globalReader ? 'Live client accounts' : 'Clients on your projects' },
    { label: 'Active monthly plans', value: String(v.activeMonthlyPlans), icon: CalendarDays, href: '/app/video/projects', hint: 'Video plans in production' },
    { label: 'Videos in production', value: String(v.videosInProduction), icon: Clapperboard, href: '/app/video', hint: 'Stages idea to social prep' },
    { label: 'Awaiting client approval', value: String(v.videosAwaitingClient), icon: Eye, href: '/app/video/deliverables?status=CLIENT_REVIEW', hint: 'Client review / revision' },
    { label: 'Delivered this month', value: String(v.videosDeliveredMonth), icon: CheckCircle2, href: '/app/video/deliverables?status=DELIVERED', hint: 'Handed over since the 1st' },
    { label: 'Overdue videos', value: String(v.overdueVideos), icon: AlertTriangle, href: '/app/video', hint: 'Past deadline, not terminal', danger: v.overdueVideos > 0 },
    ...(f ? [
      { label: 'Monthly revenue', value: fmtMoney(f.monthlyRevenue), icon: Wallet, href: '/app/finance', hint: 'Active video plans, agreed price' },
      { label: 'Outstanding payments', value: fmtMoney(f.outstandingPayments), icon: Receipt, href: '/app/finance', hint: 'Invoices minus payments recorded' },
      { label: 'Active retainers', value: fmtMoney(f.activeRetainers), icon: Repeat, href: '/app/finance', hint: 'Contract value, active projects' },
    ] : []),
  ]

  // Unified activity feed — pipeline transitions + audit log entries, newest first.
  const feed: FeedItem[] = [
    ...data.recentActivity.map(a => ({
      id: `p-${a.id}`,
      kind: 'pipeline' as const,
      when: a.createdAt,
      title: `${a.deliverable.title} · ${a.fromStatus ? `${a.fromStatus} to ` : ''}${a.toStatus.replaceAll('_', ' ').toLowerCase()}`,
      detail: `by ${a.changedByName}${a.reason ? ` — ${a.reason}` : ''}`,
      href: `/app/video/deliverables/${a.deliverable.id}`,
      stage: a.toStatus,
    })),
    ...auditLogs.map(l => ({
      id: `a-${l.id}`,
      kind: 'audit' as const,
      when: l.createdAt,
      title: l.summary,
      detail: `${l.actorName} · ${l.action.replaceAll('_', ' ').toLowerCase()}`,
      href: null,
      stage: null,
    })),
  ].sort((x, y) => new Date(y.when).getTime() - new Date(x.when).getTime()).slice(0, 20)

  const maxDeptWork = Math.max(1, ...(data.departmentBreakdown ?? []).map(d => d.openWork))

  const quickLinks = [
    ...(globalReader ? [{ label: 'Clients', href: '/app/clients', icon: Building2 }] : []),
    ...(globalReader ? [{ label: 'Projects', href: '/app/projects', icon: Briefcase }] : []),
    { label: 'Video pipeline', href: '/app/video', icon: Film },
    { label: "ASTA's Galaxy", href: '/app/galaxy', icon: Sparkles },
    ...(globalReader ? [{ label: 'Team', href: '/app/team', icon: Users }] : []),
    ...(financeReader ? [{ label: 'Finance', href: '/app/finance', icon: Wallet }] : []),
    { label: 'Calendar', href: '/app/calendar', icon: CalendarDays },
  ]

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <h1 className="asta-heading text-3xl sm:text-[2.1rem] font-semibold leading-tight text-white">
            Welcome back, {me.name.split(' ')[0]}.
          </h1>
          <p className="text-[#A3A3A3] text-sm mt-1">
            {globalReader ? 'Agency-wide view — every project, video and team at a glance.' : 'Your scope — the projects and videos you are assigned to.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {quickLinks.map(q => (
            <Button
              key={q.label}
              variant="outline"
              size="sm"
              asChild
              className="rounded-lg border-[#292929] bg-[#141414] text-[#D4D4D4] hover:bg-[#202020] hover:text-white hover:border-[#3a3a3a] transition-colors"
            >
              <Link href={q.href}><q.icon className="h-3.5 w-3.5 mr-1.5 text-[#A3A3A3]" />{q.label}</Link>
            </Button>
          ))}
        </div>
      </div>

      {/* Summary — clients, plans, pipeline, finance */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(c => (
          <Link key={c.label} href={c.href} className="group">
            <Card className={`h-full transition-all duration-150 bg-[#121212] hover:bg-[#161616] ${c.danger ? 'border-rose-500/40 hover:border-rose-500/60' : 'border-[#292929] hover:border-[#404040]'}`}>
              <CardContent className="pt-5 pb-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-medium text-[#A3A3A3]">{c.label}</p>
                    <p className={`text-[1.75rem] font-bold mt-1.5 leading-none tabular-nums ${c.danger ? 'text-rose-400' : 'text-white'}`}>{c.value}</p>
                  </div>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${c.danger ? 'border-rose-500/30 bg-rose-500/10 text-rose-400' : 'border-[#292929] bg-[#181818] text-[#A3A3A3] group-hover:text-white'} transition-colors`}>
                    <c.icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-xs text-[#737373] mt-3">{c.hint}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Stage 1: Role-scoped SLA Radar — real transition timestamps & payment math */}
      <SlaRadarCard />

      {v.overdueVideos > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>{v.overdueVideos} video{v.overdueVideos > 1 ? 's' : ''} past deadline</AlertTitle>
          <AlertDescription>
            <Link href="/app/video" className="underline">Open the video dashboard</Link> to review the overdue edit list and missing footage.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between pb-3">
            <CardTitle className="text-base text-white">Active projects</CardTitle>
            <Button variant="ghost" size="sm" asChild className="text-[#A3A3A3] hover:text-white"><Link href="/app/projects">View all <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link></Button>
          </CardHeader>
          <CardContent>
            {data.projects.length === 0 ? (
              <p className="text-sm text-[#737373] py-6 text-center">No active projects at the moment.</p>
            ) : (
              <div className="space-y-2.5">
                {data.projects.slice(0, 6).map(p => (
                  <Link key={p.id} href={`/app/projects/${p.id}`} className="flex items-center gap-3 rounded-lg border border-[#292929] bg-[#161616] p-3 hover:border-[#404040] hover:bg-[#1c1c1c] transition-colors">
                    {p.serviceType === 'VIDEO_PRODUCTION' ? <Film className="h-4 w-4 text-white shrink-0" /> : <MonitorSmartphone className="h-4 w-4 text-[#A3A3A3] shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white truncate">{p.name}</p>
                      <p className="text-xs text-[#A3A3A3]">{p.reference} · {p.client.name} · {p._count.tasks} tasks{p._count.deliverables ? ` · ${p._count.deliverables} videos` : ''}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <PriorityBadge priority={p.priority} />
                      <StatusBadge status={p.status} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between pb-3">
              <CardTitle className="text-base text-white">My tasks</CardTitle>
              <Button variant="ghost" size="sm" asChild className="text-[#A3A3A3] hover:text-white"><Link href="/app/tasks?mine=true">All <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link></Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.tasks.length === 0 ? <p className="text-sm text-[#737373] py-4 text-center">All caught up. No pending tasks.</p> : data.tasks.slice(0, 5).map(t => (
                <div key={t.id} className="flex items-center gap-2 rounded-lg border border-[#292929] bg-[#161616] px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-white truncate">{t.title}</p>
                    <p className="text-xs text-[#A3A3A3]">{t.project?.name ?? 'General'}{t.dueDate ? ` · due ${fmtDate(t.dueDate)}` : ''}</p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between pb-3">
              <CardTitle className="text-base text-white">Upcoming</CardTitle>
              <Button variant="ghost" size="sm" asChild className="text-[#A3A3A3] hover:text-white"><Link href="/app/calendar">Calendar <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link></Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {[...data.upcomingShoots.map(s => ({ id: s.id, kind: 'Shoot', title: s.title, when: `${fmtDate(s.date)} · ${s.startTime}`, href: `/app/video/shoots/${s.id}` })),
                ...data.upcomingMeetings.map(m => ({ id: m.id, kind: 'Meeting', title: m.title, when: fmtDateTime(m.startAt), href: '/app/calendar' }))].slice(0, 6).map(ev => (
                <Link key={`${ev.kind}-${ev.id}`} href={ev.href} className="flex items-center gap-3 rounded-lg border border-[#292929] bg-[#161616] px-3 py-2 hover:border-[#404040] transition-colors">
                  <CalendarDays className="h-4 w-4 text-[#A3A3A3] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-white truncate">{ev.title}</p>
                    <p className="text-xs text-[#A3A3A3]">{ev.kind} · {ev.when}</p>
                  </div>
                </Link>
              ))}
              {data.upcomingShoots.length === 0 && data.upcomingMeetings.length === 0 && <p className="text-sm text-[#737373] py-4 text-center">Nothing scheduled.</p>}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Department performance — org-wide, global readers only */}
        {data.departmentBreakdown && data.departmentBreakdown.length > 0 && (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base">Departments</CardTitle>
              <Button variant="ghost" size="sm" asChild><Link href="/app/team">Team <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link></Button>
            </CardHeader>
            <CardContent>
              <CardDescription className="mb-3">People per department and their open workload (videos, scripts, projects, tasks).</CardDescription>
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {data.departmentBreakdown.map(d => (
                  <div key={d.department}>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <p className="text-sm font-medium truncate">{d.department}</p>
                      <p className="text-xs text-muted-foreground whitespace-nowrap">
                        {d.employeeCount} {d.employeeCount === 1 ? 'person' : 'people'} · {d.openWork} open
                      </p>
                    </div>
                    <Progress value={(d.openWork / maxDeptWork) * 100} className="h-2" aria-label={`${d.department}: ${d.openWork} open work items`} />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Global activity feed — pipeline transitions + audit trail */}
        <Card className={data.departmentBreakdown ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">Activity</CardTitle>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <GitBranch className="h-3.5 w-3.5" /> pipeline{auditAllowed && <><ScrollText className="h-3.5 w-3.5 ml-2 inline" /> audit</>}
            </div>
          </CardHeader>
          <CardContent>
            {feed.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No recent activity yet — transitions and actions will appear here.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {feed.map(item => {
                  const content = (
                    <div className="flex items-start gap-3 rounded-md border px-3 py-2 min-w-0">
                      {item.stage
                        ? <StageBadge status={item.stage} compact className="mt-0.5 shrink-0" />
                        : <ScrollText className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{item.title}</p>
                        {item.detail && <p className="text-xs text-muted-foreground truncate">{item.detail}</p>}
                      </div>
                      <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">{fmtDateTime(item.when)}</span>
                    </div>
                  )
                  return item.href
                    ? <Link key={item.id} href={item.href} className="block hover:opacity-90">{content}</Link>
                    : <div key={item.id}>{content}</div>
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {data.counts.myTasks > 0 && (
        <Alert>
          <ListChecks className="h-4 w-4" />
          <AlertTitle>{data.counts.myTasks} task{data.counts.myTasks > 1 ? 's' : ''} assigned to you</AlertTitle>
          <AlertDescription><Link href="/app/tasks?mine=true" className="underline">Open your task list</Link></AlertDescription>
        </Alert>
      )}
    </div>
  )
}
