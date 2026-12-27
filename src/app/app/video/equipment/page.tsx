'use client'

import { useEffect, useState, FormEvent } from 'react'
import { api } from '@/lib/client'
import { StatusBadge } from '@/components/status-badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Wrench, Plus, Loader2, CalendarClock, Trash2, Pencil } from 'lucide-react'
import { anyRoleCan } from '@/lib/rbac-shared'
import { useMe } from '@/components/app-shell'
import { toast } from '@/hooks/use-toast'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

interface Item {
  id: string; name: string; category: string | null; serial: string | null; status: string; notes: string | null
  reservations: Array<{ id: string; startAt: string; endAt: string; session: { id: string; title: string; date: string; startTime: string; endTime: string } }>
}

const STATUS_COLORS: Record<string, string> = {
  AVAILABLE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  RESERVED: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  MAINTENANCE: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  RETIRED: 'bg-[#181818] text-[#737373] border-[#292929]',
}

/* ── Delete — allowed while the kit has no reservation history ───────── */
function DeleteEquipmentButton({ item, onDeleted }: { item: Item; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function remove() {
    setBusy(true); setErr(null)
    try {
      await api(`/api/video/equipment/${item.id}`, { method: 'DELETE' })
      onDeleted()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to delete')
      setBusy(false)
    }
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Delete ${item.name}`} title="Delete equipment" disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5 text-destructive" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this equipment item?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{item.name}&rdquo; will be removed from the inventory. Kit with reservation history cannot be deleted — retire it instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/* ── Edit — name, category, serial, status and kit notes ─────────────── */
function EditEquipmentButton({ item, onSaved }: { item: Item; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setErr(null); setBusy(true)
    try {
      await api(`/api/video/equipment/${item.id}`, { method: 'PATCH', body: {
        name: String(fd.get('name') ?? ''),
        category: String(fd.get('category') ?? ''),
        serial: String(fd.get('serial') ?? ''),
        status: String(fd.get('status') ?? item.status),
        notes: String(fd.get('notes') ?? ''),
      } })
      toast({ title: 'Equipment updated', description: String(fd.get('name') ?? item.name) })
      setOpen(false); onSaved()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update equipment')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`Edit equipment ${item.name}`} title="Edit equipment">
          <Pencil className="h-3.5 w-3.5" />Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit equipment</DialogTitle>
          <DialogDescription>Kit inventory details and condition. Reserved kit should be marked RETIRED, not deleted.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSave} className="space-y-4">
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <div className="space-y-1.5"><Label htmlFor="eqe-name">Name</Label><Input id="eqe-name" name="name" required maxLength={160} defaultValue={item.name} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="eqe-cat">Category</Label><Input id="eqe-cat" name="category" maxLength={80} defaultValue={item.category ?? ''} placeholder="Camera / Audio / Lighting" /></div>
            <div className="space-y-1.5"><Label htmlFor="eqe-serial">Serial</Label><Input id="eqe-serial" name="serial" maxLength={120} defaultValue={item.serial ?? ''} /></div>
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select name="status" defaultValue={item.status}>
              <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['AVAILABLE', 'RESERVED', 'MAINTENANCE', 'RETIRED'].map(s => <SelectItem key={s} value={s}>{s.replaceAll('_', ' ')}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="eqe-notes">Notes</Label><Textarea id="eqe-notes" name="notes" rows={3} maxLength={1000} defaultValue={item.notes ?? ''} placeholder="Condition, accessories, service history" /></div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function EquipmentPage() {
  const { me } = useMe()
  const canManage = me ? anyRoleCan(me?.roles?.length ? me.roles : [me.role], 'equipment.manage') : false
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = () => api<{ items: Item[] }>('/api/video/equipment').then(d => setItems(d.items)).catch(e => setError(e.message))
  useEffect(() => { load() }, [])

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setBusy(true)
    try {
      await api('/api/video/equipment', { method: 'POST', body: {
        name: String(fd.get('name')), category: String(fd.get('category')) || undefined, serial: String(fd.get('serial')) || undefined,
      } })
      setBusy(false); load()
    } catch { setBusy(false) }
  }

  async function setStatus(id: string, status: string) {
    await api(`/api/video/equipment/${id}`, { method: 'PATCH', body: { status } }).catch(() => {})
    load()
  }

  if (error) return <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Wrench className="h-6 w-6 text-primary" /> Equipment</h1>
          <p className="text-muted-foreground text-sm">Kit inventory with reservation tracking — double-bookings are flagged when scheduling shoots.</p>
        </div>
        <Dialog>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />Add equipment</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add equipment item</DialogTitle></DialogHeader>
            <form onSubmit={onCreate} className="space-y-4">
              <div className="space-y-1.5"><Label htmlFor="eq-name">Name</Label><Input id="eq-name" name="name" required maxLength={160} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="eq-cat">Category</Label><Input id="eq-cat" name="category" placeholder="Camera / Audio / Lighting" /></div>
                <div className="space-y-1.5"><Label htmlFor="eq-serial">Serial</Label><Input id="eq-serial" name="serial" /></div>
              </div>
              <DialogFooter><Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Add</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {!items && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-32" />)}</div>}
      {items && (
        items.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground"><Wrench className="h-10 w-10 mx-auto mb-3 opacity-30" /><p className="font-medium">No equipment registered</p></CardContent></Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map(item => (
              <Card key={item.id}>
                <CardContent className="pt-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.category ?? 'Kit'}{item.serial ? ` · ${item.serial}` : ''}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] uppercase font-semibold border rounded px-1.5 py-0.5 ${STATUS_COLORS[item.status]}`}>{item.status}</span>
                      {canManage && <EditEquipmentButton item={item} onSaved={load} />}
                      {canManage && <DeleteEquipmentButton item={item} onDeleted={load} />}
                    </div>
                  </div>
                  {item.notes && <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{item.notes}</p>}
                  {item.reservations.length > 0 && (
                    <div className="mt-3 space-y-1 border-t pt-2">
                      {item.reservations.slice(0, 3).map(r => (
                        <p key={r.id} className="text-xs text-muted-foreground flex items-center gap-1">
                          <CalendarClock className="h-3 w-3" />{new Date(r.startAt).toLocaleDateString('en-GB')} {r.session.startTime}–{r.session.endTime} · {r.session.title}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-1.5 pt-3">
                    {['AVAILABLE', 'MAINTENANCE', 'RETIRED'].filter(s => s !== item.status).map(s => (
                      <Button key={s} size="sm" variant="outline" className="h-7 text-xs" onClick={() => setStatus(item.id, s)}>{s === 'AVAILABLE' ? 'Mark available' : s === 'MAINTENANCE' ? 'Maintenance' : 'Retire'}</Button>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}
    </div>
  )
}
