'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { api, fmtDate, fmtMoney } from '@/lib/client'
import { formatDurationHours } from '@/lib/sla-settings'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { MessageDispatchButtons } from '@/components/message-dispatch-buttons'
import { AlertTriangle, CalendarDays, CheckCircle2, Clock, Eye, Receipt } from 'lucide-react'

interface RadarResponse {
  totalAlerts: number
  shoots: Array<{
    id: string; reference: string; title: string; date: string; startTime: string; endTime: string
    projectName: string; clientName: string; clientPhone: string | null; clientEmail: string | null
    managerName: string | null; crewNames: string[]
    missingEquipment: boolean; missingCallSheet: boolean; href: string
  }>
  editing: Array<{
    id: string; reference: string; title: string; status: string; projectName: string; clientName: string
    editorName: string | null; hoursInStage: number; enteredAt: string; enteredBy: string; href: string
  }>
  clientReviews: Array<{
    id: string; reference: string; title: string; projectName: string; clientName: string
    clientPhone: string | null; clientEmail: string | null; pmName: string | null
    daysWaiting: number; sentAt: string; href: string
  }>
  invoices: Array<{
    id: string; number: string; clientName: string; clientPhone: string | null; clientEmail: string | null
    projectName: string | null; status: string; bucket: 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING' | 'PARTIAL'
    amount: number; paidAmount: number; outstandingAmount: number; dueDate: string | null; href: string
  }>
}

export function SlaRadarCard() {
  const [radar, setRadar] = useState<RadarResponse | null>(null)

  useEffect(() => {
    api<RadarResponse>('/api/sla/radar')
      .then(setRadar)
      .catch(() => {})
  }, [])

  if (!radar) return null

  return (
    <Card className={`relative overflow-hidden ${radar.totalAlerts > 0 ? 'border-amber-500/40' : 'border-[#292929]'}`}>
      {/* Subtle monochrome silk wave backdrop matching mockup */}
      <svg
        className="pointer-events-none absolute right-0 top-0 h-full w-1/2 opacity-30"
        viewBox="0 0 420 140"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M 40 140 C 120 40, 260 110, 420 12 L 420 140 Z" fill="rgba(255,255,255,0.06)" />
        <path d="M 40 140 C 120 40, 260 110, 420 12" stroke="rgba(255,255,255,0.22)" strokeWidth="1" fill="none" />
      </svg>
      <CardHeader className="relative z-10 flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="space-y-1.5">
          <CardTitle className="text-base flex items-center gap-2 text-white">
            {radar.totalAlerts > 0 ? (
              <AlertTriangle className="h-4 w-4 text-amber-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-[#A3A3A3]" />
            )}
            Needs Attention — SLA Radar
          </CardTitle>
          <Badge
            variant={radar.totalAlerts > 0 ? 'destructive' : 'secondary'}
            className={radar.totalAlerts === 0 ? 'bg-[#1f1f1f] text-[#A3A3A3] border border-[#292929] font-medium' : ''}
          >
            {radar.totalAlerts === 0 ? 'All clear' : `${radar.totalAlerts} alert${radar.totalAlerts === 1 ? '' : 's'}`}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="relative z-10 space-y-4">
        {radar.totalAlerts === 0 ? (
          <p className="text-sm text-[#A3A3A3]">
            No delayed edits, overdue client reviews, unconfirmed upcoming shoots, or pending invoice alerts right now.
          </p>
        ) : (
          <div className="space-y-3">
            {radar.shoots.map(s => (
              <div key={s.id} className="rounded-lg border p-3 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-medium flex items-center gap-2 flex-wrap">
                    <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{s.title}</span>
                    <Badge variant="outline">{s.reference}</Badge>
                    {s.missingEquipment && <Badge variant="destructive">No equipment</Badge>}
                    {s.missingCallSheet && <Badge variant="destructive">Call sheet incomplete</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {s.clientName} · {s.projectName} · {fmtDate(s.date)} {s.startTime}–{s.endTime}
                    {s.managerName ? ` · Manager: ${s.managerName}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MessageDispatchButtons
                    type="shoot_reminder"
                    phone={s.clientPhone}
                    email={s.clientEmail}
                    context={{ clientName: s.clientName, projectName: s.projectName, shootDateLabel: `${fmtDate(s.date)} ${s.startTime}` }}
                  />
                  <Button asChild size="sm" variant="ghost"><Link href={s.href}>Open shoot</Link></Button>
                </div>
              </div>
            ))}

            {radar.editing.map(e => (
              <div key={e.id} className="rounded-lg border p-3 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-medium flex items-center gap-2 flex-wrap">
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{e.title}</span>
                    <Badge variant="outline">{e.status.replaceAll('_', ' ')}</Badge>
                    <Badge variant="secondary">{formatDurationHours(e.hoursInStage)} in stage</Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {e.clientName} · {e.projectName}
                    {e.editorName ? ` · Editor: ${e.editorName}` : ''} · Entered by {e.enteredBy}
                  </p>
                </div>
                <Button asChild size="sm" variant="outline"><Link href={e.href}>Open video</Link></Button>
              </div>
            ))}

            {radar.clientReviews.map(r => (
              <div key={r.id} className="rounded-lg border p-3 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-medium flex items-center gap-2 flex-wrap">
                    <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{r.title}</span>
                    <Badge variant="destructive">{r.daysWaiting}d awaiting client</Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.clientName} · {r.projectName} · Sent {fmtDate(r.sentAt)}
                    {r.pmName ? ` · PM: ${r.pmName}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MessageDispatchButtons
                    type="review_link"
                    phone={r.clientPhone}
                    email={r.clientEmail}
                    context={{ clientName: r.clientName, projectName: r.projectName }}
                  />
                  <Button asChild size="sm" variant="ghost"><Link href={r.href}>Open video</Link></Button>
                </div>
              </div>
            ))}

            {radar.invoices.map(inv => (
              <div key={inv.id} className="rounded-lg border p-3 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-medium flex items-center gap-2 flex-wrap">
                    <Receipt className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{inv.number}</span>
                    <Badge variant={inv.bucket === 'OVERDUE' ? 'destructive' : 'secondary'}>
                      {inv.bucket.replaceAll('_', ' ')}
                    </Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {inv.clientName} · Total {fmtMoney(inv.amount)} · Paid {fmtMoney(inv.paidAmount)} ·{' '}
                    <strong className="text-foreground">Outstanding {fmtMoney(inv.outstandingAmount)}</strong>
                    {inv.dueDate ? ` · Due ${fmtDate(inv.dueDate)}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MessageDispatchButtons
                    type="invoice_reminder"
                    phone={inv.clientPhone}
                    email={inv.clientEmail}
                    context={{
                      clientName: inv.clientName,
                      projectName: inv.projectName ?? undefined,
                      invoiceReference: inv.number,
                      amountLabel: fmtMoney(inv.outstandingAmount),
                      dueDateLabel: inv.dueDate ? fmtDate(inv.dueDate) : undefined,
                    }}
                  />
                  <Button asChild size="sm" variant="ghost"><Link href={inv.href}>Open finance</Link></Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
