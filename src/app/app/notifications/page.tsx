'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { api, fmtDateTime } from '@/lib/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Bell, CheckCheck, Loader2, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

interface Notif { id: string; type: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string }

export default function NotificationsPage() {
  const [items, setItems] = useState<Notif[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Notif | null>(null)

  const load = useCallback(() => {
    api<{ notifications: Notif[] }>('/api/notifications').then(d => setItems(d.notifications)).catch(e => setError(e.message))
  }, [])
  useEffect(() => { load() }, [load])

  async function markAll() {
    await api('/api/notifications/read-all', { method: 'POST' }).catch(() => {})
    load()
  }
  async function markOne(id: string) {
    await api(`/api/notifications/${id}/read`, { method: 'POST' }).catch(() => {})
    load()
  }

  async function onDelete() {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      await api(`/api/notifications/${deleteTarget.id}`, { method: 'DELETE' })
      toast({ title: 'Notification deleted', description: deleteTarget.title })
      setDeleteTarget(null)
      load()
    } catch (err) {
      toast({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setBusyId(null) }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Bell className="h-6 w-6 text-primary" /> Notifications</h1>
          <p className="text-muted-foreground text-sm">In-app notifications (email delivery is not configured in this environment).</p>
        </div>
        <Button variant="outline" onClick={markAll}><CheckCheck className="h-4 w-4 mr-1.5" />Mark all as read</Button>
      </div>

      {error && <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !items && <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16" />)}</div>}

      {items && (
        items.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">
            <Bell className="h-10 w-10 mx-auto mb-3 opacity-30" /><p className="font-medium">No notifications</p>
            <p className="text-sm mt-1">You&apos;re all caught up.</p>
          </CardContent></Card>
        ) : (
          <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
            {items.map(n => {
              const inner = (
                <Card className={`${n.readAt ? 'opacity-60' : 'border-primary/30'}`}>
                  <CardContent className="py-3.5 flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{n.title}</p>
                      {n.body && <p className="text-sm text-muted-foreground mt-0.5">{n.body}</p>}
                      <p className="text-xs text-muted-foreground mt-1">{fmtDateTime(n.createdAt)} · {n.type.replaceAll('_', ' ')}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {!n.readAt && <Button size="sm" variant="ghost" onClick={(e) => { e.preventDefault(); e.stopPropagation(); markOne(n.id) }}>Mark read</Button>}
                      <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={busyId === n.id}
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDeleteTarget(n) }}
                        aria-label={`Delete notification ${n.title}`} title="Delete notification">
                        {busyId === n.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
              return n.link
                ? <Link key={n.id} href={n.link} onClick={() => markOne(n.id)} className="block">{inner}</Link>
                : <div key={n.id}>{inner}</div>
            })}
          </div>
        )
      )}

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete notification?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.title}&rdquo; will be permanently removed from your notifications.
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
