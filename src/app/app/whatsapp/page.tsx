'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, fmtDate, fmtDateTime } from '@/lib/client'
import { formatInrSimple } from '@/lib/whatsapp-format'
import { useToast } from '@/hooks/use-toast'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { CheckCircle2, Loader2, MessageCircle, Send } from 'lucide-react'

interface UpcomingReminder {
  invoiceId: string
  invoiceNumber: string
  clientName: string
  phone: string | null
  projectName: string | null
  outstandingAmount: number
  dueDate: string
  daysUntilDue: number
  alreadySentToday: boolean
  messageBody: string
  waLink: string | null
}

interface LogRow {
  id: string
  toPhone: string
  kind: string
  status: string
  messageBody: string
  waLink: string | null
  errorMessage: string | null
  createdAt: string
}

export default function WhatsAppRemindersPage() {
  const { toast } = useToast()
  const [apiConfigured, setApiConfigured] = useState(false)
  const [upcoming, setUpcoming] = useState<UpcomingReminder[] | null>(null)
  const [logs, setLogs] = useState<LogRow[]>([])
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api<{ apiConfigured: boolean; upcoming: UpcomingReminder[]; logs: LogRow[] }>('/api/whatsapp/reminders?days=3')
      .then(d => {
        setApiConfigured(d.apiConfigured)
        setUpcoming(d.upcoming)
        setLogs(d.logs)
        setError(null)
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load WhatsApp reminders'))
  }, [])

  useEffect(() => { load() }, [load])

  async function runNow() {
    setRunning(true)
    try {
      const res = await api<{ apiConfigured: boolean; sent: number; queuedManual: number; skipped: number; failed: number }>('/api/whatsapp/reminders', {
        method: 'POST',
        body: { windowDays: 3 },
      })
      toast({
        title: res.apiConfigured ? 'WhatsApp reminders sent' : 'WhatsApp queue prepared',
        description: `Sent: ${res.sent} · Ready on WhatsApp: ${res.queuedManual} · Skipped: ${res.skipped} · Failed: ${res.failed}`,
      })
      load()
    } catch (e) {
      toast({ title: 'Run failed', description: e instanceof Error ? e.message : 'Error', variant: 'destructive' })
    } finally {
      setRunning(false)
    }
  }

  if (error) return <Alert variant="destructive"><AlertTitle>Access restricted</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <MessageCircle className="h-6 w-6 text-emerald-600" /> WhatsApp Payment Reminders
          </h1>
          <p className="text-sm text-muted-foreground">
            Client payment reminders via WhatsApp.
          </p>
        </div>
        <Button onClick={runNow} disabled={running} className="bg-emerald-600 hover:bg-emerald-700 text-white">
          {running ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Send className="h-4 w-4 mr-1.5" />}
          Run 3-Day Reminders Now
        </Button>
      </div>

      {apiConfigured && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4" /> WhatsApp Cloud API connected
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Upcoming Reminders</CardTitle>
          <CardDescription>Invoices due within 3 days or overdue.</CardDescription>
        </CardHeader>
        <CardContent>
          {!upcoming ? <Skeleton className="h-28" /> : upcoming.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No clients have payments due within the next 3 days.</p>
          ) : (
            <div className="space-y-3">
              {upcoming.map(c => (
                <div key={c.invoiceId} className="rounded-lg border p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold flex items-center gap-2 flex-wrap">
                      <span>{c.clientName}</span>
                      <span className="text-xs font-mono font-normal text-muted-foreground">{c.invoiceNumber}</span>
                      <Badge variant={c.daysUntilDue < 0 ? 'destructive' : 'secondary'}>
                        {c.daysUntilDue < 0 ? `${Math.abs(c.daysUntilDue)}d overdue` : c.daysUntilDue === 0 ? 'Due today' : `Due in ${c.daysUntilDue}d`}
                      </Badge>
                      {c.alreadySentToday && <Badge variant="outline">Reminded today</Badge>}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {c.projectName ?? 'Project'} · Due {fmtDate(c.dueDate)} · Phone: {c.phone ?? 'Missing'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="font-bold">{formatInrSimple(c.outstandingAmount)}</p>
                    {c.waLink && (
                      <Button asChild size="sm" variant="outline">
                        <a href={c.waLink} target="_blank" rel="noopener noreferrer">
                          <MessageCircle className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Open WhatsApp
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">WhatsApp Delivery Log</CardTitle></CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No WhatsApp reminders triggered yet.</p>
          ) : (
            <div className="space-y-2">
              {logs.map(l => (
                <div key={l.id} className="rounded border p-3 text-xs flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-medium flex items-center gap-2">
                      <span>+{l.toPhone}</span>
                      <Badge variant={l.status === 'SENT' ? 'default' : l.status === 'FAILED' ? 'destructive' : 'outline'} className="text-[10px]">
                        {l.status}
                      </Badge>
                      <span className="text-muted-foreground">{fmtDateTime(l.createdAt)}</span>
                    </p>
                    <p className="text-muted-foreground line-clamp-2">{l.messageBody}</p>
                    {l.errorMessage && <p className="text-amber-700">{l.errorMessage}</p>}
                  </div>
                  {l.waLink && (
                    <Button asChild size="sm" variant="ghost" className="h-7">
                      <a href={l.waLink} target="_blank" rel="noopener noreferrer">Open WhatsApp</a>
                    </Button>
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
