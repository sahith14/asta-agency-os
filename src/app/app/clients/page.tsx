'use client'

import { useCallback, useEffect, useState, FormEvent } from 'react'
import Link from 'next/link'
import { api } from '@/lib/client'
import { anyRoleCan } from '@/lib/rbac-shared'
import { useMe } from '@/components/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Users, Plus, Search, Loader2, Pencil, Trash2, Copy, MessageCircle } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

const CATEGORIES = ['Restaurant', 'Cafe / Coffee Shop', 'Food and Beverage', 'Real Estate / Property', 'Retail', 'Hospitality', 'Corporate', 'Events', 'Personal Brand', 'Automotive', 'Healthcare / Professional Services', 'Other']

interface ClientRow {
  id: string; name: string; businessCategory: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null
  address: string | null; notes: string | null; isActive: boolean
  _count: { projects: number; invoices: number }
}

const EMPTY_EDIT = { name: '', businessCategory: 'Other', contactName: '', contactEmail: '', contactPhone: '', address: '', notes: '', isActive: 'active' }

export default function ClientsPage() {
  const { me } = useMe()
  const canManage = me ? anyRoleCan(me?.roles?.length ? me.roles : [me.role], 'clients.manage') : false
  const [clients, setClients] = useState<ClientRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [editOpen, setEditOpen] = useState(false)
  const [editing, setEditing] = useState<ClientRow | null>(null)
  const [editForm, setEditForm] = useState({ ...EMPTY_EDIT })
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ClientRow | null>(null)
  const [loginReveal, setLoginReveal] = useState<{ name: string; email: string; temporaryPassword: string; portalUrl: string; waLink: string | null } | null>(null)

  const load = useCallback(() => {
    api<{ clients: ClientRow[] }>('/api/clients?pageSize=100').then(d => setClients(d.clients)).catch(e => setError(e.message))
  }, [])
  useEffect(() => { load() }, [load])

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setFormError(null); setBusy(true)
    try {
      const res = await api<{ client: ClientRow; clientLogin?: { email: string; temporaryPassword: string; portalUrl: string; waLink: string | null } }>('/api/clients', { method: 'POST', body: {
        name: String(fd.get('name')), businessCategory: String(fd.get('category')),
        contactName: String(fd.get('contactName')) || undefined,
        contactEmail: String(fd.get('contactEmail')) || undefined,
        contactPhone: String(fd.get('contactPhone')) || undefined,
        address: String(fd.get('address')) || undefined,
        notes: String(fd.get('notes')) || undefined,
      } })
      setOpen(false)
      load()
      if (res.clientLogin) {
        setLoginReveal({
          name: res.client.name,
          email: res.clientLogin.email,
          temporaryPassword: res.clientLogin.temporaryPassword,
          portalUrl: res.clientLogin.portalUrl,
          waLink: res.clientLogin.waLink,
        })
      }
    } catch (err) { setFormError(err instanceof Error ? err.message : 'Failed') } finally { setBusy(false) }
  }

  function openEdit(c: ClientRow) {
    setEditing(c)
    setEditForm({
      name: c.name,
      businessCategory: c.businessCategory || 'Other',
      contactName: c.contactName ?? '',
      contactEmail: c.contactEmail ?? '',
      contactPhone: c.contactPhone ?? '',
      address: c.address ?? '',
      notes: c.notes ?? '',
      isActive: c.isActive ? 'active' : 'archived',
    })
    setEditOpen(true)
  }

  async function onEditSave(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    if (editForm.name.trim().length < 1) {
      toast({ title: 'Missing details', description: 'Business name is required.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await api(`/api/clients/${editing.id}`, { method: 'PATCH', body: {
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

  async function onDelete() {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      await api(`/api/clients/${deleteTarget.id}`, { method: 'DELETE' })
      toast({ title: 'Client archived', description: `${deleteTarget.name} was removed from the active directory (their projects and invoices are kept).` })
      setDeleteTarget(null)
      load()
    } catch (err) {
      toast({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setBusyId(null) }
  }

  const filtered = clients?.filter(c => !search || c.name.toLowerCase().includes(search.toLowerCase()) || c.contactName?.toLowerCase().includes(search.toLowerCase()))

  // Permission denied — show only the restricted notice (the API already blocked the data)
  if (error) return (
    <Alert variant="destructive"><AlertTitle>Access restricted</AlertTitle>
      <AlertDescription>{error}</AlertDescription></Alert>
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Users className="h-6 w-6 text-primary" /> Clients</h1>
          <p className="text-muted-foreground text-sm">One shared client directory across website and video services.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />New client</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New client</DialogTitle></DialogHeader>
            <form onSubmit={onCreate} className="space-y-4">
              {formError && <Alert variant="destructive"><AlertDescription>{formError}</AlertDescription></Alert>}
              <div className="space-y-1.5"><Label htmlFor="c-name">Business name</Label><Input id="c-name" name="name" required maxLength={160} /></div>
              <div className="space-y-1.5"><Label>Business category</Label>
                <Select name="category" defaultValue="Other"><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="c-contact">Contact name</Label><Input id="c-contact" name="contactName" /></div>
                <div className="space-y-1.5"><Label htmlFor="c-email">Contact email</Label><Input id="c-email" name="contactEmail" type="email" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="c-phone">Contact phone</Label><Input id="c-phone" name="contactPhone" /></div>
                <div className="space-y-1.5"><Label htmlFor="c-address">Address</Label><Input id="c-address" name="address" /></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="c-notes">Notes</Label><Textarea id="c-notes" name="notes" rows={2} /></div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Create client</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search clients…" className="pl-8" aria-label="Search clients" />
      </div>

      {error && <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !clients && <div className="grid gap-4 md:grid-cols-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}</div>}

      {filtered && (
        filtered.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">
            <Users className="h-10 w-10 mx-auto mb-3 opacity-30" /><p className="font-medium">No clients yet</p>
            <p className="text-sm mt-1">Add your first client to start building projects.</p>
          </CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map(c => (
              <Link key={c.id} href={`/app/clients/${c.id}`}>
                <Card className="hover:border-primary/40 transition-colors h-full">
                  <CardContent className="pt-5">
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-xs text-muted-foreground">{c.businessCategory}</p>
                    <p className="text-sm mt-3">{c.contactName ?? '—'}</p>
                    <p className="text-xs text-muted-foreground">{c.contactEmail ?? ''} {c.contactPhone ?? ''}</p>
                    <div className="mt-3 flex gap-3 text-xs text-muted-foreground">
                      <span>{c._count.projects} project{c._count.projects !== 1 ? 's' : ''}</span>
                      <span>{c._count.invoices} invoice{c._count.invoices !== 1 ? 's' : ''}</span>
                    </div>
                    {canManage && (
                      <div className="mt-3 flex items-center gap-2 pt-2 border-t" onClick={e => { e.preventDefault(); e.stopPropagation() }}>
                        <Button size="sm" variant="outline" onClick={e => { e.preventDefault(); e.stopPropagation(); openEdit(c) }} aria-label={`Edit client ${c.name}`}>
                          <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                        </Button>
                        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={e => { e.preventDefault(); e.stopPropagation(); setDeleteTarget(c) }} aria-label={`Delete client ${c.name}`}>
                          <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )
      )}

      {/* Edit client dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit client</DialogTitle></DialogHeader>
          <form onSubmit={onEditSave} className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="ec-name">Business name</Label><Input id="ec-name" value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} required maxLength={160} /></div>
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
              <div className="space-y-1.5"><Label htmlFor="ec-contact">Contact name</Label><Input id="ec-contact" value={editForm.contactName} onChange={e => setEditForm(f => ({ ...f, contactName: e.target.value }))} maxLength={120} /></div>
              <div className="space-y-1.5"><Label htmlFor="ec-email">Contact email</Label><Input id="ec-email" type="email" value={editForm.contactEmail} onChange={e => setEditForm(f => ({ ...f, contactEmail: e.target.value }))} maxLength={200} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="ec-phone">Contact phone</Label><Input id="ec-phone" value={editForm.contactPhone} onChange={e => setEditForm(f => ({ ...f, contactPhone: e.target.value }))} maxLength={60} /></div>
              <div className="space-y-1.5"><Label htmlFor="ec-address">Address</Label><Input id="ec-address" value={editForm.address} onChange={e => setEditForm(f => ({ ...f, address: e.target.value }))} maxLength={400} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="ec-notes">Notes</Label><Textarea id="ec-notes" rows={3} value={editForm.notes} onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))} maxLength={4000} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete client?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.name}&rdquo; will be archived and removed from the client directory. Their projects and invoices are kept and can be restored later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={e => { e.preventDefault(); onDelete() }}>
              {busyId === deleteTarget?.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* Auto-generated Client Login Details (shown ONCE after creation) */}
      <Dialog open={!!loginReveal} onOpenChange={o => { if (!o) setLoginReveal(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Client Login Created — {loginReveal?.name}</DialogTitle>
          </DialogHeader>
          {loginReveal && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground text-xs">
                Copy or send these credentials on WhatsApp now — the temporary password is shown only once.
              </p>
              <div className="rounded-md border bg-muted/40 p-3 space-y-1.5 font-mono text-xs">
                <p><span className="text-muted-foreground">Portal:</span> {loginReveal.portalUrl}</p>
                <p><span className="text-muted-foreground">Email:</span> {loginReveal.email}</p>
                <p><span className="text-muted-foreground">Temp Password:</span> <strong>{loginReveal.temporaryPassword}</strong></p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button" variant="outline" size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(`Portal: ${loginReveal.portalUrl}\nEmail: ${loginReveal.email}\nPassword: ${loginReveal.temporaryPassword}`)
                    toast({ title: 'Login details copied' })
                  }}
                >
                  <Copy className="h-3.5 w-3.5 mr-1" /> Copy Details
                </Button>
                {loginReveal.waLink && (
                  <Button asChild size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                    <a href={loginReveal.waLink} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="h-3.5 w-3.5 mr-1" /> Send on WhatsApp
                    </a>
                  </Button>
                )}
              </div>
            </div>
          )}
          <DialogFooter><Button onClick={() => setLoginReveal(null)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
