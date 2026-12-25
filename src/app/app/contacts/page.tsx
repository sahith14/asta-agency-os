'use client'

import { useCallback, useEffect, useState, FormEvent } from 'react'
import { api } from '@/lib/client'
import { roleCan } from '@/lib/rbac-shared'
import { useMe } from '@/components/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { UserCircle, Plus, Search, Loader2, Mail, Phone, Pencil, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

interface Contact { id: string; name: string; email: string | null; phone: string | null; company: string | null; jobTitle: string | null; client: { id: string; name: string } | null }

export default function ContactsPage() {
  const { me } = useMe()
  const canEdit = me ? roleCan(me.role, 'contacts.manage') : false
  const canDelete = me ? ['OWNER', 'CLIENT_MANAGER'].includes(me.role) : false
  const [contacts, setContacts] = useState<Contact[] | null>(null)
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([])
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [editTarget, setEditTarget] = useState<Contact | null>(null)
  const [editForm, setEditForm] = useState({ name: '', email: '', phone: '', company: '', jobTitle: '', clientId: 'none' })
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Contact | null>(null)

  const load = useCallback(() => {
    api<{ contacts: Contact[] }>('/api/contacts').then(d => setContacts(d.contacts)).catch(e => setError(e.message))
  }, [])
  useEffect(() => {
    load()
    api<{ clients: Array<{ id: string; name: string }> }>('/api/clients?pageSize=100').then(d => setClients(d.clients)).catch(() => {})
  }, [load])

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setBusy(true)
    try {
      await api('/api/contacts', { method: 'POST', body: {
        name: String(fd.get('name')), email: String(fd.get('email')) || undefined,
        phone: String(fd.get('phone')) || undefined, company: String(fd.get('company')) || undefined,
        jobTitle: String(fd.get('jobTitle')) || undefined,
        clientId: String(fd.get('clientId')) !== 'none' ? String(fd.get('clientId')) : undefined,
      } })
      setBusy(false)
      toast({ title: 'Contact created', description: String(fd.get('name')) })
      load()
    } catch (err) {
      setBusy(false)
      toast({ title: 'Failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    }
  }

  function openEdit(c: Contact) {
    setEditTarget(c)
    setEditForm({
      name: c.name,
      email: c.email ?? '',
      phone: c.phone ?? '',
      company: c.company ?? '',
      jobTitle: c.jobTitle ?? '',
      clientId: c.client?.id ?? 'none',
    })
  }

  async function onEditSave(e: FormEvent) {
    e.preventDefault()
    if (!editTarget) return
    if (editForm.name.trim().length < 1) {
      toast({ title: 'Missing details', description: 'Name is required.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await api(`/api/contacts/${editTarget.id}`, { method: 'PATCH', body: {
        name: editForm.name.trim(),
        email: editForm.email.trim() || undefined,
        phone: editForm.phone.trim() || undefined,
        company: editForm.company.trim() || undefined,
        jobTitle: editForm.jobTitle.trim() || undefined,
        clientId: editForm.clientId === 'none' ? null : editForm.clientId,
      } })
      toast({ title: 'Contact updated', description: editForm.name.trim() })
      setEditTarget(null)
      load()
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setSaving(false) }
  }

  async function onDelete() {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      await api(`/api/contacts/${deleteTarget.id}`, { method: 'DELETE' })
      toast({ title: 'Contact deleted', description: deleteTarget.name })
      setDeleteTarget(null)
      load()
    } catch (err) {
      toast({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setBusyId(null) }
  }

  const filtered = contacts?.filter(c => !search || c.name.toLowerCase().includes(search.toLowerCase()) || c.company?.toLowerCase().includes(search.toLowerCase()) || c.email?.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><UserCircle className="h-6 w-6 text-primary" /> Contacts</h1>
          <p className="text-muted-foreground text-sm">People directory across clients and prospects.</p>
        </div>
        <Dialog>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />New contact</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New contact</DialogTitle></DialogHeader>
            <form onSubmit={onCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="ct-name">Name</Label><Input id="ct-name" name="name" required maxLength={120} /></div>
                <div className="space-y-1.5"><Label htmlFor="ct-job">Job title</Label><Input id="ct-job" name="jobTitle" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="ct-email">Email</Label><Input id="ct-email" name="email" type="email" /></div>
                <div className="space-y-1.5"><Label htmlFor="ct-phone">Phone</Label><Input id="ct-phone" name="phone" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="ct-company">Company</Label><Input id="ct-company" name="company" /></div>
                <div className="space-y-1.5"><Label>Linked client</Label>
                  <Select name="clientId" defaultValue="none"><SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="none">—</SelectItem>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
                </div>
              </div>
              <DialogFooter><Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Add contact</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search contacts…" className="pl-8" aria-label="Search contacts" />
      </div>

      {error && <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !contacts && <div className="grid gap-4 md:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-24" />)}</div>}

      {filtered && (
        filtered.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground"><UserCircle className="h-10 w-10 mx-auto mb-3 opacity-30" /><p className="font-medium">No contacts found</p></CardContent></Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map(c => (
              <Card key={c.id}>
                <CardContent className="pt-5">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.jobTitle ? `${c.jobTitle} · ` : ''}{c.company ?? c.client?.name ?? '—'}</p>
                  <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                    {c.email && <p className="flex items-center gap-1.5"><Mail className="h-3 w-3" />{c.email}</p>}
                    {c.phone && <p className="flex items-center gap-1.5"><Phone className="h-3 w-3" />{c.phone}</p>}
                  </div>
                  {(canEdit || canDelete) && (
                    <div className="mt-3 flex items-center gap-2 pt-2 border-t">
                      {canEdit && (
                        <Button size="sm" variant="outline" onClick={() => openEdit(c)} aria-label={`Edit contact ${c.name}`}>
                          <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                        </Button>
                      )}
                      {canDelete && (
                        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(c)} aria-label={`Delete contact ${c.name}`}>
                          <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}

      {/* Edit contact dialog */}
      <Dialog open={!!editTarget} onOpenChange={open => { if (!open) setEditTarget(null) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit contact</DialogTitle></DialogHeader>
          <form onSubmit={onEditSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="ec-name">Name</Label><Input id="ec-name" value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} required maxLength={120} /></div>
              <div className="space-y-1.5"><Label htmlFor="ec-job">Job title</Label><Input id="ec-job" value={editForm.jobTitle} onChange={e => setEditForm(f => ({ ...f, jobTitle: e.target.value }))} maxLength={120} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="ec-email">Email</Label><Input id="ec-email" type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} maxLength={200} /></div>
              <div className="space-y-1.5"><Label htmlFor="ec-phone">Phone</Label><Input id="ec-phone" value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} maxLength={60} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="ec-company">Company</Label><Input id="ec-company" value={editForm.company} onChange={e => setEditForm(f => ({ ...f, company: e.target.value }))} maxLength={160} /></div>
              <div className="space-y-1.5"><Label>Linked client</Label>
                <Select value={editForm.clientId} onValueChange={v => setEditForm(f => ({ ...f, clientId: v }))}>
                  <SelectTrigger aria-label="Linked client"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete contact?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.name}&rdquo; will be removed permanently. Client and enquiry records stay untouched.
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
    </div>
  )
}
