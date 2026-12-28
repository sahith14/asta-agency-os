'use client'

import { useEffect, useState, FormEvent } from 'react'
import { api } from '@/lib/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'
import type { SlaSettings } from '@/lib/sla-settings'
import { Settings, Loader2, AlertTriangle } from 'lucide-react'

export default function SettingsPage() {
  const { toast } = useToast()
  const [settings, setSettings] = useState<Record<string, string> | null>(null)
  const [defaultMarket, setDefaultMarket] = useState<'IN' | 'GB'>('GB')
  const [sla, setSla] = useState<SlaSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [slaBusy, setSlaBusy] = useState(false)

  const load = () => {
    api<{ settings: Record<string, string> }>('/api/settings')
      .then(d => {
        setSettings(d.settings)
        setDefaultMarket(d.settings.defaultMarket === 'IN' ? 'IN' : 'GB')
      })
      .catch(e => setError(e.message))
    api<{ settings: SlaSettings }>('/api/sla/settings').then(d => setSla(d.settings)).catch(() => {})
  }
  useEffect(() => { load() }, [])

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const rawName = String(fd.get('agencyName') ?? '').trim()
    const rawEmail = String(fd.get('supportEmail') ?? '').trim()
    const rawQc = String(fd.get('qc') ?? '')
    setBusy(true)
    try {
      const res = await api<{ settings: Record<string, string> }>('/api/settings', {
        method: 'PUT',
        body: {
          ...(rawName ? { agencyName: rawName } : {}),
          supportEmail: rawEmail || null,
          defaultMarket,
          internalQcChecklist: rawQc.trim() ? rawQc : null,
        },
      })
      setSettings(res.settings)
      setDefaultMarket(res.settings.defaultMarket === 'IN' ? 'IN' : 'GB')
      toast({ title: 'Settings saved' })
    } catch (err) {
      toast({ title: 'Failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  async function saveSla() {
    if (!sla) return
    setSlaBusy(true)
    try {
      const res = await api<{ settings: SlaSettings }>('/api/sla/settings', { method: 'PUT', body: sla })
      setSla(res.settings)
      toast({ title: 'SLA Radar settings saved' })
    } catch (err) {
      toast({ title: 'Failed to save SLA settings', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    } finally {
      setSlaBusy(false)
    }
  }

  if (error) return <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Settings className="h-6 w-6 text-primary" /> Settings</h1>
      </div>

      {!settings ? <Skeleton className="h-64" /> : (
        <Card>
          <CardHeader><CardTitle className="text-base">Agency settings</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={onSave} className="space-y-4 max-w-xl">
              <div className="space-y-1.5"><Label htmlFor="s-name">Agency name</Label><Input id="s-name" name="agencyName" defaultValue={settings.agencyName ?? ''} maxLength={120} /></div>
              <div className="space-y-1.5"><Label htmlFor="s-email">Public support email</Label><Input id="s-email" name="supportEmail" type="email" defaultValue={settings.supportEmail ?? ''} placeholder="asta@astaportal.online" /></div>
              <div className="space-y-1.5">
                <Label htmlFor="s-market">Default public pricing market (for new visitors)</Label>
                <Select value={defaultMarket} onValueChange={v => setDefaultMarket(v === 'IN' ? 'IN' : 'GB')}>
                  <SelectTrigger id="s-market"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GB">United Kingdom · GBP (£)</SelectItem>
                    <SelectItem value="IN">India · INR (₹)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Visitors who manually choose India or UK keep their own preference locally.</p>
              </div>
              <div className="space-y-1.5"><Label htmlFor="s-qc">Internal QC checklist (one item per line)</Label>
                <Textarea id="s-qc" name="qc" rows={6} defaultValue={settings.internalQcChecklist ?? ''} /></div>
              <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save settings</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {sla && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-primary" /> SLA Radar thresholds</CardTitle>
            <CardDescription>Configure alert windows and toggle individual dashboard radar categories.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 max-w-2xl">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="sla-shoot">Upcoming shoot window (hours)</Label>
                <Input id="sla-shoot" type="number" min={1} max={336} value={sla.shootAlertHours} onChange={e => setSla({ ...sla, shootAlertHours: Math.max(1, Number(e.target.value) || 48) })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sla-edit">Editing queue delay (hours)</Label>
                <Input id="sla-edit" type="number" min={1} max={336} value={sla.editingDelayHours} onChange={e => setSla({ ...sla, editingDelayHours: Math.max(1, Number(e.target.value) || 48) })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sla-qc">Internal review delay (hours)</Label>
                <Input id="sla-qc" type="number" min={1} max={336} value={sla.internalReviewHours} onChange={e => setSla({ ...sla, internalReviewHours: Math.max(1, Number(e.target.value) || 48) })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sla-cr">Client review delay (days)</Label>
                <Input id="sla-cr" type="number" min={1} max={60} value={sla.clientReviewDays} onChange={e => setSla({ ...sla, clientReviewDays: Math.max(1, Number(e.target.value) || 3) })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sla-inv">Upcoming invoice window (days)</Label>
                <Input id="sla-inv" type="number" min={1} max={60} value={sla.invoiceUpcomingDays} onChange={e => setSla({ ...sla, invoiceUpcomingDays: Math.max(1, Number(e.target.value) || 3) })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sla-grace">Overdue grace period (days)</Label>
                <Input id="sla-grace" type="number" min={0} max={30} value={sla.invoiceOverdueGraceDays} onChange={e => setSla({ ...sla, invoiceOverdueGraceDays: Math.max(0, Number(e.target.value) || 0) })} />
              </div>
            </div>
            <div className="flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2"><Switch checked={sla.enableShoots} onCheckedChange={v => setSla({ ...sla, enableShoots: v })} /> Upcoming shoots</label>
              <label className="flex items-center gap-2"><Switch checked={sla.enableEditing} onCheckedChange={v => setSla({ ...sla, enableEditing: v })} /> Editing delays</label>
              <label className="flex items-center gap-2"><Switch checked={sla.enableClientReview} onCheckedChange={v => setSla({ ...sla, enableClientReview: v })} /> Client reviews</label>
              <label className="flex items-center gap-2"><Switch checked={sla.enableInvoices} onCheckedChange={v => setSla({ ...sla, enableInvoices: v })} /> Invoices</label>
            </div>
            <Button onClick={saveSla} disabled={slaBusy}>{slaBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save SLA thresholds</Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
