'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, fmtDate, setStoredToken } from '@/lib/client'
import { formatInrSimple } from '@/lib/whatsapp-format'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Film, Loader2, LogOut, Receipt } from 'lucide-react'

interface PortalData {
  client: { id: string; name: string; contactName: string | null } | null
  projects: Array<{
    id: string; reference: string; name: string; serviceType: string; status: string
    deliverables: Array<{ id: string; number: number; title: string; status: string; deadline: string | null }>
  }>
  invoices: Array<{
    id: string; number: string; amount: number; paidAmount: number; outstandingAmount: number
    status: string; dueDate: string | null
  }>
}

export default function ClientPortalPage() {
  const router = useRouter()
  const [data, setData] = useState<PortalData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api<PortalData>('/api/portal/overview')
      .then(setData)
      .catch(() => router.replace('/login'))
      .finally(() => setLoading(false))
  }, [router])

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {})
    setStoredToken(null)
    router.push('/login')
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-black">
        <Loader2 className="h-7 w-7 animate-spin text-black/50" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white text-black">
      <header className="border-b border-black/15 bg-black text-white">
        <div className="mx-auto max-w-5xl px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/55">ASTA AGENCY — Client Portal</p>
            <h1 className="text-lg font-bold">{data.client?.name ?? 'Your Workspace'}</h1>
          </div>
          <Button variant="outline" size="sm" onClick={logout} className="border-white/30 text-white hover:bg-white hover:text-black">
            <LogOut className="h-3.5 w-3.5 mr-1.5" /> Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 space-y-8">
        <section className="space-y-3">
          <h2 className="text-base font-bold flex items-center gap-2"><Film className="h-4 w-4" /> Your Projects &amp; Reels</h2>
          {data.projects.length === 0 ? (
            <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No active projects yet.</CardContent></Card>
          ) : (
            data.projects.map(p => (
              <Card key={p.id}>
                <CardHeader className="pb-2 flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base">{p.name}</CardTitle>
                    <p className="text-xs text-muted-foreground">{p.reference} · {p.serviceType.replaceAll('_', ' ')}</p>
                  </div>
                  <Badge variant="outline">{p.status}</Badge>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  {p.deliverables.map(d => (
                    <div key={d.id} className="flex items-center justify-between gap-2 text-sm border-t pt-2 first:border-0 first:pt-0">
                      <span className="truncate"><strong>#{String(d.number).padStart(2, '0')}</strong> {d.title}</span>
                      <Badge variant="secondary" className="text-[10px] shrink-0">{d.status.replaceAll('_', ' ')}</Badge>
                    </div>
                  ))}
                  {p.deliverables.length === 0 && <p className="text-xs text-muted-foreground">Work items will appear here as production kicks off.</p>}
                </CardContent>
              </Card>
            ))
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-bold flex items-center gap-2"><Receipt className="h-4 w-4" /> Invoices &amp; Payments</h2>
          {data.invoices.length === 0 ? (
            <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No invoices issued yet.</CardContent></Card>
          ) : (
            <div className="space-y-2">
              {data.invoices.map(inv => (
                <Card key={inv.id}>
                  <CardContent className="py-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold">{inv.number}</p>
                      <p className="text-xs text-muted-foreground">Due {fmtDate(inv.dueDate)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{formatInrSimple(inv.amount)}</p>
                      {inv.outstandingAmount > 0 && inv.paidAmount > 0 && (
                        <p className="text-xs text-amber-700">Remaining: {formatInrSimple(inv.outstandingAmount)}</p>
                      )}
                      <Badge variant="outline" className="mt-1 text-[10px]">{inv.status}</Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
