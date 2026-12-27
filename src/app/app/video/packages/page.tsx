'use client'

import { useEffect, useState, FormEvent } from 'react'
import { api, fmtMoney } from '@/lib/client'
import { currencySymbol } from '@/lib/currency'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Package, Plus, Loader2, Trash2, Pencil } from 'lucide-react'
import { anyRoleCan } from '@/lib/rbac-shared'
import { useMe } from '@/components/app-shell'
import { toast } from '@/hooks/use-toast'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

interface Pkg {
  id: string; name: string; description: string | null; businessCategory: string; videoCount: number
  shootSessions: number; revisionRounds: number; price: number | null; isActive: boolean
  deliverableFormats: string | null; turnaroundDays: number | null; licensingTerms: string | null; additionalWorkTerms: string | null
}

const CATEGORIES = ['Restaurant', 'Cafe / Coffee Shop', 'Food and Beverage', 'Real Estate / Property', 'Retail', 'Hospitality', 'Corporate', 'Events', 'Personal Brand', 'Automotive', 'Healthcare / Professional Services', 'Other']

/* ── Delete — only packages never used by a real video project ─────────── */
function DeletePackageButton({ pkg, onDeleted }: { pkg: Pkg; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function remove() {
    setBusy(true); setErr(null)
    try {
      await api(`/api/video/packages/${pkg.id}`, { method: 'DELETE' })
      toast({ title: 'Package deleted', description: pkg.name })
      onDeleted()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to delete'
      setErr(msg)
      toast({ title: 'Delete failed', description: msg, variant: 'destructive' })
      setBusy(false)
    }
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Delete package ${pkg.name}`} title="Delete package" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 text-destructive" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this package?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{pkg.name}&rdquo; will be removed. Packages already attached to video projects cannot be deleted — archive those instead so contracts stay intact.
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

/* ── Edit — every commercial term of the package ───────────────────────── */
function EditPackageButton({ pkg, onSaved, isFounder }: { pkg: Pkg; onSaved: () => void; isFounder: boolean }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setErr(null); setBusy(true)
    try {
      await api(`/api/video/packages/${pkg.id}`, { method: 'PATCH', body: {
        name: String(fd.get('name')),
        description: String(fd.get('description')),
        businessCategory: String(fd.get('category')),
        videoCount: parseInt(String(fd.get('videoCount'))) || 0,
        shootSessions: parseInt(String(fd.get('shoots'))) || 0,
        revisionRounds: parseInt(String(fd.get('revisions'))) || 0,
        price: fd.get('price') ? parseFloat(String(fd.get('price'))) : undefined,
        deliverableFormats: String(fd.get('formats')),
        turnaroundDays: fd.get('turnaround') ? parseInt(String(fd.get('turnaround'))) : undefined,
        licensingTerms: String(fd.get('licensing')),
        additionalWorkTerms: String(fd.get('extra')),
        isActive: fd.get('isActive') === 'on',
      } })
      toast({ title: 'Package updated', description: `${String(fd.get('name'))} — existing contract snapshots are unaffected.` })
      setOpen(false); onSaved()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update package')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`Edit package ${pkg.name}`} title="Edit package">
          <Pencil className="h-3.5 w-3.5" />Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit package</DialogTitle>
          <DialogDescription>Client contracts recorded on projects keep their snapshot — these edits apply to future work only.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSave} className="space-y-4">
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <div className="space-y-1.5"><Label htmlFor="pe-name">Package name</Label><Input id="pe-name" name="name" required maxLength={160} defaultValue={pkg.name} /></div>
          <div className="space-y-1.5"><Label htmlFor="pe-desc">Description</Label><Textarea id="pe-desc" name="description" rows={2} defaultValue={pkg.description ?? ''} /></div>
          <div className="space-y-1.5">
            <Label>Business category</Label>
            <Select name="category" defaultValue={CATEGORIES.includes(pkg.businessCategory) ? pkg.businessCategory : 'Other'}>
              <SelectTrigger aria-label="Business category"><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5"><Label htmlFor="pe-count">Included videos</Label><Input id="pe-count" name="videoCount" type="number" min={0} max={500} defaultValue={pkg.videoCount} /></div>
            <div className="space-y-1.5"><Label htmlFor="pe-shoots">Shoot sessions</Label><Input id="pe-shoots" name="shoots" type="number" min={0} max={100} defaultValue={pkg.shootSessions} /></div>
            <div className="space-y-1.5"><Label htmlFor="pe-rev">Revision rounds</Label><Input id="pe-rev" name="revisions" type="number" min={0} max={20} defaultValue={pkg.revisionRounds} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {isFounder && <div className="space-y-1.5"><Label htmlFor="pe-price">Price ({currencySymbol()})</Label><Input id="pe-price" name="price" type="number" min={0} step="0.01" defaultValue={pkg.price ?? ''} /></div>}
            <div className="space-y-1.5"><Label htmlFor="pe-turn">Turnaround (days)</Label><Input id="pe-turn" name="turnaround" type="number" min={0} max={365} defaultValue={pkg.turnaroundDays ?? ''} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="pe-formats">Deliverable formats</Label><Input id="pe-formats" name="formats" defaultValue={pkg.deliverableFormats ?? ''} placeholder="9:16 vertical, 1080x1920" /></div>
          <div className="space-y-1.5"><Label htmlFor="pe-lic">Licensing terms</Label><Input id="pe-lic" name="licensing" defaultValue={pkg.licensingTerms ?? ''} /></div>
          <div className="space-y-1.5"><Label htmlFor="pe-extra">Additional-work pricing rules</Label><Input id="pe-extra" name="extra" defaultValue={pkg.additionalWorkTerms ?? ''} placeholder="Extra reel £95 each" /></div>
          <div className="flex items-center gap-2">
            <Checkbox id="pe-active" name="isActive" defaultChecked={pkg.isActive} />
            <Label htmlFor="pe-active" className="text-sm font-normal">Active (offered to new projects)</Label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function PackagesPage() {
  const { me } = useMe()
  const canManageRole = me ? anyRoleCan(me?.roles?.length ? me.roles : [me.role], 'packages.manage') : false
  const isFounder = me ? (me.roles ?? [me.role]).includes('OWNER') : false
  const [packages, setPackages] = useState<Pkg[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [canManage, setCanManage] = useState(true)

  const load = () => api<{ packages: Pkg[] }>('/api/video/packages?includeArchived=true').then(d => setPackages(d.packages)).catch(e => setError(e.message))
  useEffect(() => { load() }, [])

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setBusy(true)
    try {
      await api('/api/video/packages', { method: 'POST', body: {
        name: String(fd.get('name')), description: String(fd.get('description')) || undefined,
        businessCategory: String(fd.get('category')),
        videoCount: parseInt(String(fd.get('videoCount'))) || 0,
        shootSessions: parseInt(String(fd.get('shoots'))) || 1,
        revisionRounds: parseInt(String(fd.get('revisions'))) || 1,
        price: fd.get('price') ? parseFloat(String(fd.get('price'))) : undefined,
        deliverableFormats: String(fd.get('formats')) || undefined,
        turnaroundDays: fd.get('turnaround') ? parseInt(String(fd.get('turnaround'))) : undefined,
        licensingTerms: String(fd.get('licensing')) || undefined,
        additionalWorkTerms: String(fd.get('extra')) || undefined,
      } })
      setBusy(false); load()
    } catch (err) {
      setBusy(false)
      if (err instanceof Error && err.message.includes('permission')) setCanManage(false)
    }
  }

  async function toggleActive(pkg: Pkg) {
    await api(`/api/video/packages/${pkg.id}`, { method: 'PATCH', body: { isActive: !pkg.isActive } }).catch(() => {})
    load()
  }

  if (error) return <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Package className="h-6 w-6 text-primary" /> Video packages</h1>
          <p className="text-muted-foreground text-sm">Reusable commercial packages. Client contracts snapshot the package at creation — later edits never rewrite agreements.</p>
        </div>
        <Dialog>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />New package</Button></DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Create video package</DialogTitle></DialogHeader>
            <form onSubmit={onCreate} className="space-y-4">
              <div className="space-y-1.5"><Label htmlFor="p-name">Package name</Label><Input id="p-name" name="name" required maxLength={160} placeholder="e.g. Restaurant Monthly Reels — 6 Videos" /></div>
              <div className="space-y-1.5"><Label htmlFor="p-desc">Description</Label><Textarea id="p-desc" name="description" rows={2} /></div>
              <div className="space-y-1.5">
                <Label>Business category</Label>
                <Select name="category" defaultValue="Other">
                  <SelectTrigger aria-label="Business category"><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5"><Label htmlFor="p-count">Included videos</Label><Input id="p-count" name="videoCount" type="number" min={0} max={500} defaultValue={6} /></div>
                <div className="space-y-1.5"><Label htmlFor="p-shoots">Shoot sessions</Label><Input id="p-shoots" name="shoots" type="number" min={0} max={100} defaultValue={1} /></div>
                <div className="space-y-1.5"><Label htmlFor="p-rev">Revision rounds</Label><Input id="p-rev" name="revisions" type="number" min={0} max={20} defaultValue={2} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {isFounder && <div className="space-y-1.5"><Label htmlFor="p-price">Price ({currencySymbol()})</Label><Input id="p-price" name="price" type="number" min={0} step="0.01" /></div>}
                <div className="space-y-1.5"><Label htmlFor="p-turn">Turnaround (days)</Label><Input id="p-turn" name="turnaround" type="number" min={0} max={365} /></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="p-formats">Deliverable formats</Label><Input id="p-formats" name="formats" placeholder="9:16 vertical, 1080x1920" /></div>
              <div className="space-y-1.5"><Label htmlFor="p-lic">Licensing terms</Label><Input id="p-lic" name="licensing" /></div>
              <div className="space-y-1.5"><Label htmlFor="p-extra">Additional-work pricing rules</Label><Input id="p-extra" name="extra" placeholder="Extra reel £95 each" /></div>
              <DialogFooter><Button type="submit" disabled={busy || !canManage}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Create package</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {!packages && <div className="grid gap-4 md:grid-cols-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-40" />)}</div>}
      {packages && (
        packages.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground"><Package className="h-10 w-10 mx-auto mb-3 opacity-30" /><p className="font-medium">No packages defined yet</p></CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {packages.map(p => (
              <Card key={p.id} className={p.isActive ? '' : 'opacity-60'}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{p.name}</CardTitle>
                      <CardDescription>{p.description}</CardDescription>
                    </div>
                    <Badge variant="outline" className={p.isActive ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25' : 'bg-[#181818] text-[#737373] border-[#292929]'}>{p.isActive ? 'Active' : 'Archived'}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="text-sm space-y-1">
                  <p><strong>{p.videoCount}</strong> videos · <strong>{p.shootSessions}</strong> shoot session{p.shootSessions !== 1 ? 's' : ''} · <strong>{p.revisionRounds}</strong> revision round{p.revisionRounds !== 1 ? 's' : ''}</p>
                  <p className="text-muted-foreground">{p.businessCategory}{p.deliverableFormats ? ` · ${p.deliverableFormats}` : ''}{p.turnaroundDays ? ` · ${p.turnaroundDays}-day turnaround` : ''}</p>
                  <p className="text-muted-foreground">{p.licensingTerms ?? 'Licensing TBC'}</p>
                  <div className="flex items-center justify-between pt-2">
                    <span className="font-bold">{isFounder ? (p.price !== null ? fmtMoney(p.price) : 'Custom') : 'Scope package'}</span>
                    <div className="flex items-center gap-1.5">
                      {canManageRole && <EditPackageButton pkg={p} onSaved={load} isFounder={isFounder} />}
                      <Button size="sm" variant="outline" onClick={() => toggleActive(p)}>{p.isActive ? 'Archive' : 'Restore'}</Button>
                      {canManageRole && <DeletePackageButton pkg={p} onDeleted={load} />}
                    </div>
                  </div>
                  {p.additionalWorkTerms && <p className="text-xs text-muted-foreground pt-1 border-t">Extras: {p.additionalWorkTerms}</p>}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}
    </div>
  )
}
