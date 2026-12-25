'use client'

import { useEffect, useState, useCallback, FormEvent } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { api } from '@/lib/client'
import { anyRoleCan } from '@/lib/rbac-shared'
import { useMe } from '@/components/app-shell'
import { StatusBadge } from '@/components/status-badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft, Loader2, Pencil, Trash2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

const CATEGORIES = ['Restaurant', 'Cafe / Coffee Shop', 'Food and Beverage', 'Real Estate / Property', 'Retail', 'Hospitality', 'Corporate', 'Events', 'Personal Brand', 'Automotive', 'Healthcare / Professional Services', 'Other']

interface ClientDetail {
  id: string; name: string; businessCategory: string; contactName: string | null; contactEmail: string | null
  contactPhone: string | null; address: string | null; notes: string | null; isActive: boolean
  projects: Array<{ id: string; name: string; reference: string; serviceType: string; status: string; targetDate: string | null }>
  _count: { invoices: number }
}

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { me } = useMe()
  const { toast } = useToast()
  const canManage = me ? anyRoleCan(me?.roles?.length ? me.roles : [me.role], 'clients.manage') : false
  const [client, setClient] = useState<ClientDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  // Client edit dialog
  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState({ name: '', businessCategory: 'Other', contactName: '', contactEmail: '', contactPhone: '', address: '', notes: '', isActive: 'active' })
  const [deleteTarget, setDeleteTarget] = useState(false)

  const load = useCallback(() => {
    api<{ client: ClientDetail }>(`/api/clients/${id}`).then(d => setClient(d.client)).catch(e => setError(e.message))
  }, [id])
  useEffect(() => { load() }, [load])

  function openEdit() {
    if (!client) return
    setEditForm({
      name: client.name,
      businessCategory: client.businessCategory || 'Other',
      contactName: client.contactName ?? '',
      contactEmail: client.contactEmail ?? '',
      contactPhone: client.contactPhone ?? '',
      address: client.address ?? '',
      notes: client.notes ?? '',
      isActive: client.isActive ? 'active' : 'archived',
    })
    setEditOpen(true)
  }

  async function onEditSave(e: FormEvent) {
    e.preventDefault()
    if (!client) return
    if (editForm.name.trim().length < 1) {
      toast({ title: 'Missing details', description: 'Business name is required.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await api(`/api/clients/${id}`, { method: 'PATCH', body: {
        name: editForm.name.trim(),
        businessCategory: editForm.businessCategory,
        contactName: editForm.contactName.trim() || undefined,
        contactEmail: editForm.contactEmail.trim() || undefined,
        contactPhone: editForm.contactPhone.trim() || undefined,
        address: editForm.address.trim() || undefined,
        notes: editForm.notes.trim() || undefined,
        isActive: editForm.isActive === 'active',
      } })
      toast({ title: 'Client updated', description: editForm.name.trim() })
      setEditOpen(false)
      load()
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setSaving(false) }
  }

  async function onArchive() {
    if (!client) return
    setBusyId(client.id)
    try {
      await api(`/api/clients/${id}`, { method: 'DELETE' })
      toast({ title: 'Client archived', description: `${client.name} was removed from the active directory (their projects and invoices are kept).` })
      router.push('/app/clients')
    } catch (err) {
      toast({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
      setBusyId(null)
    }
  }

  if (error) return <Alert variant="destructive"><AlertTitle>Cannot open client</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>
  if (!client) return <div className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-48" /></div>

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" className="mb-1 -ml-2" asChild><Link href="/app/clients"><ArrowLeft className="h-4 w-4 mr-1" />Clients</Link></Button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{client.name}</h1>
          <p className="text-sm text-muted-foreground">{client.businessCategory} · {client.contactName ?? '—'} · {client.contactEmail ?? ''} {client.contactPhone ?? ''}</p>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={openEdit}><Pencil className="h-4 w-4 mr-1" />Edit client</Button>
            <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(true)} aria-label={`Delete client ${client.name}`}>
              <Trash2 className="h-4 w-4 mr-1" />Delete
            </Button>
          </div>
        )}
      </div>

      {client.address && <Card><CardContent className="py-4 text-sm"><span className="text-muted-foreground">Address: </span>{client.address}</CardContent></Card>}
      {client.notes && <Card><CardContent className="py-4 text-sm"><span className="text-muted-foreground">Notes: </span>{client.notes}</CardContent></Card>}

      <Card>
        <CardHeader><CardTitle className="text-base">Projects</CardTitle></CardHeader>
        <CardContent>
          {client.projects.length === 0 ? <p className="text-sm text-muted-foreground py-4 text-center">No projects yet.</p> : (
            <div className="space-y-2">
              {client.projects.map(p => (
                <Link key={p.id} href={`/app/projects/${p.id}`} className="flex items-center gap-3 rounded-lg border p-3 hover:border-primary/40">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{p.reference} · {p.serviceType === 'VIDEO_PRODUCTION' ? 'Video production' : 'Website'}</p>
                  </div>
                  <StatusBadge status={p.status} />
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit client dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit client</DialogTitle></DialogHeader>
          <form onSubmit={onEditSave} className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="dc-name">Business name</Label><Input id="dc-name" value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} required maxLength={160} /></div>
            <div className="space-y-1.5"><Label>Status</Label>
              <Select value={editForm.isActive} onValueChange={v => setEditForm(f => ({ ...f, isActive: v }))}>
                <SelectTrigger aria-label="Client status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="archived">Archived (hidden from the directory)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Business category</Label>
              <Select value={editForm.businessCategory} onValueChange={v => setEditForm(f => ({ ...f, businessCategory: v }))}>
                <SelectTrigger aria-label="Business category"><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="dc-contact">Contact name</Label><Input id="dc-contact" value={editForm.contactName} onChange={e => setEditForm(f => ({ ...f, contactName: e.target.value }))} maxLength={120} /></div>
              <div className="space-y-1.5"><Label htmlFor="dc-email">Contact email</Label><Input id="dc-email" type="email" value={editForm.contactEmail} onChange={e => setEditForm(f => ({ ...f, contactEmail: e.target.value }))} maxLength={200} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="dc-phone">Contact phone</Label><Input id="dc-phone" value={editForm.contactPhone} onChange={e => setEditForm(f => ({ ...f, contactPhone: e.target.value }))} maxLength={60} /></div>
              <div className="space-y-1.5"><Label htmlFor="dc-address">Address</Label><Input id="dc-address" value={editForm.address} onChange={e => setEditForm(f => ({ ...f, address: e.target.value }))} maxLength={400} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="dc-notes">Notes</Label><Textarea id="dc-notes" rows={3} value={editForm.notes} onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))} maxLength={4000} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Archive confirmation */}
      <AlertDialog open={deleteTarget} onOpenChange={setDeleteTarget}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete client?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{client.name}&rdquo; will be archived and removed from the active directory. Their projects and invoices are kept and can be restored later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={e => { e.preventDefault(); onArchive() }}>
              {busyId === client.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
