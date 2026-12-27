'use client'

import { useCallback, useEffect, useMemo, useRef, useState, FormEvent } from 'react'
import { api, fmtDateTime, uploadFile } from '@/lib/client'
import { useToast } from '@/hooks/use-toast'
import { VoiceStage, type VoiceParticipant } from '@/components/galaxy/voice-stage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import Link from 'next/link'
import {
  ArrowLeft, CalendarDays, Compass, Copy, Download, FileText, Hash, Loader2, Menu, MessageSquare, Paperclip, Pencil, Phone, Pin,
  Plus, Reply, Search, Send, Sparkles, Trash2, Upload, Users, Video, Volume2, X,
} from 'lucide-react'

interface GalaxyChannel {
  id: string
  serverId: string | null
  name: string
  topic: string | null
  kind: 'TEXT' | 'VOICE' | 'VIDEO' | 'DM'
  participants?: VoiceParticipant[]
}

interface GalaxyServer {
  id: string
  name: string
  description: string | null
  icon: string | null
  inviteCode: string
  isDefault: boolean
  channels: GalaxyChannel[]
}

interface GalaxyMember {
  id: string
  name: string
  role: string
  roleLabel: string
  status: string
  customStatus: string | null
}

interface GalaxyDm {
  id: string
  otherId: string
  otherName: string
  otherRole: string
  online: boolean
}

interface GalaxyMessage {
  id: string
  channelId: string
  authorId: string
  authorName: string
  authorRole: string
  body: string
  replyTo: { id: string; authorName: string; body: string } | null
  attachmentUrl: string | null
  attachmentName: string | null
  pinned: boolean
  editedAt: string | null
  createdAt: string
  reactions: Array<{ emoji: string; count: number; mine: boolean }>
}

const QUICK_EMOJIS = ['👍', '🔥', '✅', '👀', '🎬']
const ACCEPT_FILES = 'image/*,video/*,audio/*,.pdf,.zip,.txt,.csv,.md,.docx,.xlsx,.pptx'

function extOf(url: string): string {
  const clean = url.split('?')[0] ?? ''
  const dot = clean.lastIndexOf('.')
  return dot >= 0 ? clean.slice(dot).toLowerCase() : ''
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function MessageAttachment({ url, name }: { url: string; name: string | null }) {
  const ext = extOf(url)
  const label = name || url.split('/').pop() || 'Attachment'
  const isImage = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)
  const isVideo = ['.mp4', '.webm', '.mov'].includes(ext)
  const isAudio = ['.mp3', '.wav', '.ogg', '.m4a'].includes(ext)

  if (isImage) {
    return (
      <div className="mt-2 space-y-1">
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block">
          <img
            src={url}
            alt={label}
            className="max-h-72 max-w-full rounded-lg border border-white/15 bg-black object-contain hover:border-white/35 transition-colors"
          />
        </a>
        <p className="text-[11px] text-white/45">{label}</p>
      </div>
    )
  }

  if (isVideo) {
    return (
      <div className="mt-2 space-y-1 max-w-lg">
        <video
          src={url}
          controls
          preload="metadata"
          className="max-h-72 w-full rounded-lg border border-white/15 bg-black"
        />
        <a
          href={url}
          download={label}
          className="inline-flex items-center gap-1 text-[11px] text-white/55 hover:text-white"
        >
          <Download className="h-3 w-3" /> {label}
        </a>
      </div>
    )
  }

  if (isAudio) {
    return (
      <div className="mt-2 space-y-1 max-w-sm rounded-lg border border-white/15 bg-white/5 p-2.5">
        <p className="text-[11px] text-white/70 truncate flex items-center gap-1.5">
          <Paperclip className="h-3 w-3 shrink-0" /> {label}
        </p>
        <audio src={url} controls preload="metadata" className="w-full h-8" />
      </div>
    )
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      download={name || undefined}
      className="mt-1.5 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/85 hover:bg-white/10 transition-colors"
    >
      <FileText className="h-4 w-4 shrink-0 text-white/70" />
      <span className="truncate max-w-[260px]">{label}</span>
      <Download className="h-3.5 w-3.5 shrink-0 text-white/55" />
    </a>
  )
}

export default function GalaxyPage() {
  const { toast } = useToast()
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [me, setMe] = useState<{ id: string; name: string; roleLabel: string; isOwner: boolean } | null>(null)
  const [servers, setServers] = useState<GalaxyServer[]>([])
  const [discover, setDiscover] = useState<Array<{ id: string; name: string; description: string | null; icon: string | null; memberCount: number }>>([])
  const [dms, setDms] = useState<GalaxyDm[]>([])
  const [members, setMembers] = useState<GalaxyMember[]>([])
  const [loading, setLoading] = useState(true)

  const [activeServerId, setActiveServerId] = useState<string>('dms') // server id | 'dms' | 'meetings'
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null)
  const [activeVoiceChannel, setActiveVoiceChannel] = useState<GalaxyChannel | null>(null)
  const [meetings, setMeetings] = useState<Array<{ id: string; title: string; startAt: string; endAt: string; location: string | null; notes: string | null; client: { name: string } | null; project: { name: string } | null }>>([])
  const [meetingModalOpen, setMeetingModalOpen] = useState(false)
  const [mtgTitle, setMtgTitle] = useState('')
  const [mtgDate, setMtgDate] = useState('')
  const [mtgStart, setMtgStart] = useState('10:00')
  const [mtgEnd, setMtgEnd] = useState('11:00')
  const [mtgNotes, setMtgNotes] = useState('')
  const [showMembers, setShowMembers] = useState(true)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false)
  const [showPins, setShowPins] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const [messages, setMessages] = useState<GalaxyMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [replyTo, setReplyTo] = useState<GalaxyMessage | null>(null)
  const [editingMsg, setEditingMsg] = useState<GalaxyMessage | null>(null)
  const [attachUrl, setAttachUrl] = useState('')
  const [attachName, setAttachName] = useState('')
  const [attachSize, setAttachSize] = useState<number | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadPct, setUploadPct] = useState(0)

  // Modals
  const [createServerOpen, setCreateServerOpen] = useState(false)
  const [discoverOpen, setDiscoverOpen] = useState(false)
  const [createChannelOpen, setCreateChannelOpen] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteCodeInput, setInviteCodeInput] = useState('')
  const [newServerName, setNewServerName] = useState('')
  const [newServerDesc, setNewServerDesc] = useState('')
  const [newChannelName, setNewChannelName] = useState('')
  const [newChannelTopic, setNewChannelTopic] = useState('')
  const [newChannelKind, setNewChannelKind] = useState<'TEXT' | 'VOICE' | 'VIDEO'>('TEXT')

  const loadBootstrap = useCallback(async (selectFirstIfEmpty = false) => {
    try {
      const d = await api<{
        me: { id: string; name: string; roleLabel: string; isOwner: boolean }
        servers: GalaxyServer[]
        discoverServers: Array<{ id: string; name: string; description: string | null; icon: string | null; memberCount: number }>
        dms: GalaxyDm[]
        members: GalaxyMember[]
      }>('/api/galaxy/servers')
      setMe(d.me)
      setServers(d.servers)
      setDiscover(d.discoverServers)
      setDms(d.dms)
      setMembers(d.members)
      if (selectFirstIfEmpty && d.servers.length > 0) {
        const hq = d.servers[0]
        setActiveServerId(hq.id)
        const firstText = hq.channels.find(c => c.kind === 'TEXT') ?? hq.channels[0]
        if (firstText) setActiveChannelId(firstText.id)
      }
    } catch (e) {
      toast({ title: "Could not load ASTA's Galaxy", description: e instanceof Error ? e.message : 'Error', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [toast])

  const loadMeetings = useCallback(async () => {
    try {
      const d = await api<{ meetings: Array<{ id: string; title: string; startAt: string; endAt: string; location: string | null; notes: string | null; client: { name: string } | null; project: { name: string } | null }> }>('/api/meetings')
      setMeetings(d.meetings)
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    loadBootstrap(true)
    loadMeetings()
    const poll = setInterval(() => { loadBootstrap(false) }, 8000)
    return () => clearInterval(poll)
  }, [loadBootstrap, loadMeetings])

  async function scheduleMeeting(e: FormEvent) {
    e.preventDefault()
    if (!mtgTitle.trim() || !mtgDate) return
    try {
      const startAt = new Date(`${mtgDate}T${mtgStart}:00`).toISOString()
      const endAt = new Date(`${mtgDate}T${mtgEnd}:00`).toISOString()
      await api('/api/meetings', {
        method: 'POST',
        body: { title: mtgTitle.trim(), startAt, endAt, location: "ASTA's Galaxy", notes: mtgNotes.trim() || undefined },
      })
      toast({ title: 'Team meeting scheduled inside ASTA\'s Galaxy' })
      setMeetingModalOpen(false)
      setMtgTitle(''); setMtgNotes('')
      loadMeetings()
    } catch (err) {
      toast({ title: 'Could not schedule meeting', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    }
  }

  const loadMessages = useCallback(async (channelId: string) => {
    const params = new URLSearchParams()
    if (showPins) params.set('pinned', '1')
    if (searchQuery.trim()) params.set('q', searchQuery.trim())
    try {
      const d = await api<{ messages: GalaxyMessage[] }>(`/api/galaxy/channels/${channelId}/messages?${params}`)
      setMessages(d.messages)
    } catch { /* ignore transient poll */ }
  }, [showPins, searchQuery])

  useEffect(() => {
    if (!activeChannelId) return
    loadMessages(activeChannelId)
    const t = setInterval(() => loadMessages(activeChannelId), 2500)
    return () => clearInterval(t)
  }, [activeChannelId, loadMessages])

  const activeServer = useMemo(
    () => (activeServerId === 'dms' || activeServerId === 'meetings' ? null : servers.find(s => s.id === activeServerId) ?? null),
    [activeServerId, servers],
  )

  const activeChannel = useMemo(() => {
    if (!activeChannelId) return null
    for (const s of servers) {
      const ch = s.channels.find(c => c.id === activeChannelId)
      if (ch) return ch
    }
    const dm = dms.find(x => x.id === activeChannelId)
    if (dm) return { id: dm.id, serverId: null, name: dm.otherName, topic: dm.otherRole, kind: 'DM' as const }
    return null
  }, [activeChannelId, servers, dms])

  function selectServer(serverId: string) {
    setActiveServerId(serverId)
    setShowPins(false)
    setSearchQuery('')
    if (serverId === 'dms') {
      setActiveChannelId(dms[0]?.id ?? null)
      return
    }
    if (serverId === 'meetings') {
      setActiveChannelId(null)
      setMobileNavOpen(false)
      loadMeetings()
      return
    }
    const s = servers.find(x => x.id === serverId)
    const first = s?.channels.find(c => c.kind === 'TEXT') ?? s?.channels[0]
    setActiveChannelId(first?.id ?? null)
  }

  async function openDm(targetEmployeeId: string) {
    try {
      const res = await api<{ channel: { id: string } }>('/api/galaxy/channels', {
        method: 'POST',
        body: { mode: 'dm', targetEmployeeId },
      })
      await loadBootstrap(false)
      setActiveServerId('dms')
      setActiveChannelId(res.channel.id)
      setMobileNavOpen(false)
      setMobileMembersOpen(false)
    } catch (e) {
      toast({ title: 'Could not open DM', description: e instanceof Error ? e.message : 'Error', variant: 'destructive' })
    }
  }

  async function onPickFile(file: File | null) {
    if (!file || !activeChannelId) return
    setUploading(true)
    setUploadPct(0)
    try {
      const res = await uploadFile(
        '/api/galaxy/upload',
        file,
        pct => setUploadPct(pct),
        5 * 60 * 1000,
        { channelId: activeChannelId },
      )
      setAttachUrl(res.url)
      setAttachName(res.originalName)
      setAttachSize(res.sizeBytes)
      toast({ title: 'File ready to send', description: res.originalName })
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Could not upload file',
        variant: 'destructive',
      })
    } finally {
      setUploading(false)
      setUploadPct(0)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function sendMessage(e?: FormEvent) {
    e?.preventDefault()
    if (!activeChannelId || uploading || (!draft.trim() && !attachUrl.trim())) return
    setSending(true)
    try {
      if (editingMsg) {
        await api(`/api/galaxy/messages/${editingMsg.id}`, {
          method: 'PATCH',
          body: { action: 'edit', body: draft.trim() },
        })
        setEditingMsg(null)
      } else {
        await api(`/api/galaxy/channels/${activeChannelId}/messages`, {
          method: 'POST',
          body: {
            body: draft.trim() || attachName || 'Shared an attachment',
            replyToId: replyTo?.id ?? null,
            attachmentUrl: attachUrl.trim() || null,
            attachmentName: attachName.trim() || null,
          },
        })
      }
      setDraft('')
      setReplyTo(null)
      setAttachUrl('')
      setAttachName('')
      setAttachSize(null)
      await loadMessages(activeChannelId)
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 80)
    } catch (err) {
      toast({ title: 'Message failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    } finally {
      setSending(false)
    }
  }

  async function toggleReaction(msgId: string, emoji: string) {
    await api(`/api/galaxy/messages/${msgId}`, { method: 'PATCH', body: { action: 'react', emoji } }).catch(() => {})
    if (activeChannelId) loadMessages(activeChannelId)
  }

  async function togglePin(msgId: string) {
    await api(`/api/galaxy/messages/${msgId}`, { method: 'PATCH', body: { action: 'pin' } }).catch(() => {})
    if (activeChannelId) loadMessages(activeChannelId)
  }

  async function deleteMessage(msgId: string) {
    await api(`/api/galaxy/messages/${msgId}`, { method: 'DELETE' }).catch(() => {})
    if (activeChannelId) loadMessages(activeChannelId)
  }

  async function createServer(e: FormEvent) {
    e.preventDefault()
    if (!newServerName.trim()) return
    try {
      const res = await api<{ server: GalaxyServer }>('/api/galaxy/servers', {
        method: 'POST',
        body: { name: newServerName.trim(), description: newServerDesc.trim() || undefined },
      })
      setCreateServerOpen(false)
      setNewServerName('')
      setNewServerDesc('')
      await loadBootstrap(false)
      setActiveServerId(res.server.id)
      setActiveChannelId(res.server.channels[0]?.id ?? null)
      toast({ title: `Created server "${res.server.name}"` })
    } catch (err) {
      toast({ title: 'Create failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    }
  }

  async function joinServer(opts: { serverId?: string; inviteCode?: string }) {
    try {
      const res = await api<{ serverId: string; name: string }>('/api/galaxy/servers/join', {
        method: 'POST',
        body: opts,
      })
      setInviteCodeInput('')
      setDiscoverOpen(false)
      await loadBootstrap(false)
      setActiveServerId(res.serverId)
      toast({ title: `Joined "${res.name}"` })
    } catch (err) {
      toast({ title: 'Could not join server', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    }
  }

  async function createChannel(e: FormEvent) {
    e.preventDefault()
    if (!activeServer || !newChannelName.trim()) return
    try {
      const res = await api<{ channel: GalaxyChannel }>('/api/galaxy/channels', {
        method: 'POST',
        body: {
          mode: 'channel',
          serverId: activeServer.id,
          name: newChannelName.trim(),
          topic: newChannelTopic.trim() || undefined,
          kind: newChannelKind,
        },
      })
      setCreateChannelOpen(false)
      setNewChannelName('')
      setNewChannelTopic('')
      await loadBootstrap(false)
      if (newChannelKind === 'TEXT') setActiveChannelId(res.channel.id)
      else setActiveVoiceChannel(res.channel)
    } catch (err) {
      toast({ title: 'Could not create channel', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    }
  }

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-[#121215] text-white">
        <Loader2 className="h-7 w-7 animate-spin text-white/60" />
      </div>
    )
  }

  const textChannels = activeServer?.channels.filter(c => c.kind === 'TEXT') ?? []
  const voiceChannels = activeServer?.channels.filter(c => c.kind === 'VOICE' || c.kind === 'VIDEO') ?? []
  const onlineMembers = members.filter(m => m.status !== 'OFFLINE')
  const offlineMembers = members.filter(m => m.status === 'OFFLINE')

  return (
    <div className="relative h-[100dvh] lg:h-full w-full flex bg-[#141418] text-white overflow-hidden select-none">
      {/* Mobile backdrop for slide-over navigation / members drawers */}
      {(mobileNavOpen || mobileMembersOpen) && (
        <button
          type="button"
          aria-label="Close panel"
          onClick={() => { setMobileNavOpen(false); setMobileMembersOpen(false) }}
          className="fixed inset-0 z-30 bg-black/65 backdrop-blur-[2px] lg:hidden"
        />
      )}

      {/* ── Left Drawer (Mobile slide-over / Desktop always-visible panes 1+2) ── */}
      <div
        data-testid="galaxy-left-drawer"
        className={`fixed inset-y-0 left-0 z-40 flex h-full w-[min(320px,88vw)] shrink-0 shadow-2xl transition-transform duration-200 ease-out lg:static lg:z-auto lg:w-auto lg:translate-x-0 lg:shadow-none ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
      {/* ── 1. Server Rail (Discord-style) ───────────────────────────────── */}
      <div className="w-[68px] shrink-0 bg-[#0b0b0e] border-r border-white/10 py-3 flex flex-col items-center gap-2.5 overflow-y-auto">
        <Link
          href="/app"
          title="Back to AgencyOS Dashboard"
          className="h-11 w-11 rounded-2xl bg-white/10 text-white/80 hover:bg-white hover:text-black hover:rounded-xl flex items-center justify-center transition-all"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>

        <div className="w-7 h-px bg-white/15" />

        <button
          onClick={() => selectServer('dms')}
          title="Direct Messages"
          className={`h-11 w-11 rounded-2xl flex items-center justify-center transition-all ${
            activeServerId === 'dms' ? 'bg-white text-black rounded-xl' : 'bg-white/10 text-white hover:bg-white/20 hover:rounded-xl'
          }`}
        >
          <MessageSquare className="h-5 w-5" />
        </button>

        <button
          onClick={() => selectServer('meetings')}
          title="Team Meetings"
          className={`h-11 w-11 rounded-2xl flex items-center justify-center transition-all ${
            activeServerId === 'meetings' ? 'bg-white text-black rounded-xl' : 'bg-white/10 text-white hover:bg-white/20 hover:rounded-xl'
          }`}
        >
          <CalendarDays className="h-5 w-5" />
        </button>

        <div className="w-7 h-px bg-white/15" />

        {servers.map(s => (
          <button
            key={s.id}
            onClick={() => selectServer(s.id)}
            title={s.name}
            className={`h-11 w-11 rounded-2xl text-xs font-bold flex items-center justify-center transition-all ${
              activeServerId === s.id
                ? 'bg-white text-black rounded-xl ring-2 ring-white/40'
                : 'bg-white/10 text-white hover:bg-white/20 hover:rounded-xl'
            }`}
          >
            {(s.icon || s.name.slice(0, 2)).toUpperCase()}
          </button>
        ))}

        <div className="w-7 h-px bg-white/15" />

        <button
          onClick={() => setCreateServerOpen(true)}
          title="Create a Server"
          className="h-11 w-11 rounded-2xl bg-white/10 text-emerald-300 hover:bg-emerald-500 hover:text-black hover:rounded-xl flex items-center justify-center transition-all"
        >
          <Plus className="h-5 w-5" />
        </button>

        <button
          onClick={() => setDiscoverOpen(true)}
          title="Join / Discover Servers"
          className="h-11 w-11 rounded-2xl bg-white/10 text-white/80 hover:bg-white/20 hover:rounded-xl flex items-center justify-center transition-all"
        >
          <Compass className="h-5 w-5" />
        </button>
      </div>

      {/* ── 2. Channel / DM Sidebar ──────────────────────────────────────── */}
      <div className="flex-1 lg:flex-none lg:w-60 min-w-0 shrink-0 bg-[#101014] border-r border-white/10 flex flex-col">
        <div className="h-12 px-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold truncate flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-white/70 shrink-0" />
              {activeServer ? activeServer.name : activeServerId === 'meetings' ? 'Team Meetings' : "ASTA's Galaxy DMs"}
            </p>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {activeServer && (
              <button
                onClick={() => setInviteOpen(true)}
                title="Server Invite Code"
                className="text-white/55 hover:text-white p-1"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close channels"
              className="lg:hidden text-white/60 hover:text-white p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {activeServer ? (
            <>
              <div>
                <div className="px-2 mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  <span>Text Channels</span>
                  <button onClick={() => { setNewChannelKind('TEXT'); setCreateChannelOpen(true) }} className="hover:text-white" title="Add channel">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-0.5">
                  {textChannels.map(ch => (
                    <button
                      key={ch.id}
                      onClick={() => { setActiveChannelId(ch.id); setShowPins(false); setMobileNavOpen(false) }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors ${
                        activeChannelId === ch.id ? 'bg-white/15 text-white font-medium' : 'text-white/60 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Hash className="h-4 w-4 shrink-0 opacity-70" />
                      <span className="truncate">{ch.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="px-2 mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  <span>Voice &amp; Video Rooms</span>
                  <button onClick={() => { setNewChannelKind('VIDEO'); setCreateChannelOpen(true) }} className="hover:text-white" title="Add voice/video room">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-1">
                  {voiceChannels.map(ch => {
                    const live = ch.participants ?? []
                    const joined = activeVoiceChannel?.id === ch.id
                    return (
                      <div key={ch.id}>
                        <button
                          onClick={() => { setActiveVoiceChannel(ch); setMobileNavOpen(false) }}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-sm transition-colors ${
                            joined ? 'bg-emerald-500/20 text-emerald-200 font-medium' : 'text-white/65 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {ch.kind === 'VIDEO' ? <Video className="h-4 w-4 shrink-0" /> : <Volume2 className="h-4 w-4 shrink-0" />}
                            <span className="truncate">{ch.name}</span>
                          </span>
                          {live.length > 0 && (
                            <span className="text-[10px] bg-white/10 rounded px-1.5 py-0.5 tabular-nums">{live.length}</span>
                          )}
                        </button>
                        {live.length > 0 && (
                          <div className="pl-7 pr-2 pt-0.5 space-y-0.5">
                            {live.map(p => (
                              <p key={p.employeeId} className="text-[11px] text-white/55 truncate flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                                <span className="truncate">{p.employeeName}</span>
                                {p.screenSharing && <Badge variant="outline" className="text-[9px] py-0 px-1 border-emerald-500/40 text-emerald-300">LIVE</Badge>}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="px-2 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/45">Direct Messages</p>
                {dms.length === 0 ? (
                  <p className="px-2 text-xs text-white/40">Click a team member on the right to start a private chat.</p>
                ) : (
                  dms.map(dm => (
                    <button
                      key={dm.id}
                      onClick={() => { setActiveChannelId(dm.id); setMobileNavOpen(false) }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm ${
                        activeChannelId === dm.id ? 'bg-white/15 text-white font-medium' : 'text-white/65 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full shrink-0 ${dm.online ? 'bg-emerald-400' : 'bg-white/25'}`} />
                      <span className="truncate">{dm.otherName}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User footer bar */}
        {me && (
          <div className="h-14 px-3 border-t border-white/10 bg-[#0b0b0e] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="relative h-8 w-8 rounded-full bg-white text-black text-xs font-bold flex items-center justify-center shrink-0">
                {me.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0b0b0e]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{me.name}</p>
                <p className="text-[10px] text-white/45 truncate">{me.roleLabel}</p>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>

      {/* ── 3. Main Workspace (Voice Stage + Chat) ───────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#16161b]">
        {/* Channel header */}
        <div className="h-12 px-2.5 sm:px-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex items-center gap-1.5 sm:gap-2">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              data-testid="galaxy-mobile-menu-btn"
              onClick={() => { setMobileNavOpen(true); setMobileMembersOpen(false) }}
              aria-label="Open servers and channels"
              className="lg:hidden h-8 w-8 text-white/75 hover:text-white hover:bg-white/10 shrink-0"
            >
              <Menu className="h-4 w-4" />
            </Button>
            {activeChannel?.kind === 'DM' ? (
              <MessageSquare className="h-4 w-4 text-white/60 shrink-0" />
            ) : (
              <Hash className="h-4 w-4 text-white/60 shrink-0" />
            )}
            <p className="text-sm font-semibold truncate">{activeChannel?.name ?? "ASTA's Galaxy"}</p>
            {activeChannel?.topic && (
              <span className="hidden md:inline text-xs text-white/40 truncate border-l border-white/15 pl-2">
                {activeChannel.topic}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {activeChannel && (
              <>
                <Button
                  size="icon" variant="ghost"
                  className="h-8 w-8 text-white/70 hover:text-white hover:bg-white/10"
                  title="Start Voice Call"
                  onClick={() => setActiveVoiceChannel({ ...activeChannel, kind: 'VOICE' })}
                >
                  <Phone className="h-4 w-4" />
                </Button>
                <Button
                  size="icon" variant="ghost"
                  className="h-8 w-8 text-white/70 hover:text-white hover:bg-white/10"
                  title="Start HD Video / Screen Share Call"
                  onClick={() => setActiveVoiceChannel({ ...activeChannel, kind: 'VIDEO' })}
                >
                  <Video className="h-4 w-4" />
                </Button>
                <Button
                  size="icon" variant="ghost"
                  className={`h-8 w-8 hover:bg-white/10 ${showPins ? 'text-white bg-white/15' : 'text-white/70 hover:text-white'}`}
                  title="Pinned messages"
                  onClick={() => setShowPins(v => !v)}
                >
                  <Pin className="h-4 w-4" />
                </Button>
                <div className="hidden sm:flex relative w-40">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/40" />
                  <Input
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search…"
                    className="h-7 pl-7 text-xs bg-white/5 border-white/10 text-white placeholder:text-white/35"
                  />
                </div>
              </>
            )}
            <Button
              type="button"
              size="icon" variant="ghost"
              data-testid="galaxy-members-btn"
              className={`h-8 w-8 hover:bg-white/10 ${showMembers || mobileMembersOpen ? 'text-white bg-white/15' : 'text-white/70 hover:text-white'}`}
              title="Toggle members"
              aria-label="Toggle members"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setMobileMembersOpen(v => !v)
                  setMobileNavOpen(false)
                } else {
                  setShowMembers(v => !v)
                }
              }}
            >
              <Users className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Active WebRTC Voice / HD Video / Screen Share Stage */}
        {activeVoiceChannel && me && (
          <VoiceStage
            channelId={activeVoiceChannel.id}
            channelName={activeVoiceChannel.name}
            channelKind={activeVoiceChannel.kind}
            meId={me.id}
            meName={me.name}
            meRole={me.roleLabel}
            onLeave={() => {
              setActiveVoiceChannel(null)
              loadBootstrap(false)
            }}
          />
        )}

        {/* Messages stream or Team Meetings Hub */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 select-text">
          {activeServerId === 'meetings' ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h2 className="text-lg font-bold flex items-center gap-2"><CalendarDays className="h-5 w-5" /> Team Meetings</h2>
                  <p className="text-xs text-white/50">All studio meetings live inside ASTA&apos;s Galaxy — jump directly into HD video &amp; screen share.</p>
                </div>
                <Button size="sm" className="bg-white text-black hover:bg-white/85" onClick={() => setMeetingModalOpen(true)}>
                  <Plus className="h-4 w-4 mr-1" /> Schedule Meeting
                </Button>
              </div>
              {meetings.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-10 text-center text-sm text-white/50">
                  No meetings scheduled yet. Click <strong className="text-white">Schedule Meeting</strong> or join any voice/video room from a server!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {meetings.map(mtg => {
                    const room = servers[0]?.channels.find(c => c.kind === 'VIDEO') ?? servers[0]?.channels.find(c => c.kind === 'VOICE')
                    return (
                      <div key={mtg.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm">{mtg.title}</p>
                          <p className="text-xs text-white/55 mt-0.5">
                            {fmtDateTime(mtg.startAt)} – {new Date(mtg.endAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                            {mtg.client ? ` · ${mtg.client.name}` : ''}{mtg.project ? ` · ${mtg.project.name}` : ''}
                          </p>
                          {mtg.notes && <p className="text-xs text-white/45 mt-1">{mtg.notes}</p>}
                        </div>
                        {room && (
                          <Button
                            size="sm"
                            className="bg-emerald-500 text-black hover:bg-emerald-400"
                            onClick={() => setActiveVoiceChannel({ ...room, name: mtg.title, kind: 'VIDEO' })}
                          >
                            <Video className="h-4 w-4 mr-1" /> Join Video Call
                          </Button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : !activeChannel ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-white/50 gap-2">
              <Sparkles className="h-8 w-8 opacity-40" />
              <p className="text-sm font-medium text-white/80">Welcome to ASTA&apos;s Galaxy</p>
              <p className="text-xs max-w-sm">Select a server channel, start a direct message, or jump into a voice/video room for HD calls and screen sharing.</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="py-12 text-center text-white/45 text-sm">
              {showPins ? 'No pinned messages in this channel yet.' : `No messages in #${activeChannel.name} yet — say hello!`}
            </div>
          ) : (
            messages.map(m => (
              <div key={m.id} className="group relative rounded-lg px-2.5 py-1.5 hover:bg-white/[0.04] transition-colors">
                {m.replyTo && (
                  <p className="text-[11px] text-white/45 mb-0.5 pl-10 truncate">
                    ↳ Replying to <strong>{m.replyTo.authorName}</strong>: {m.replyTo.body}
                  </p>
                )}
                <div className="flex items-start gap-3">
                  <div className="h-8 w-8 rounded-full bg-white/15 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {m.authorName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-sm font-semibold">{m.authorName}</span>
                      <span className="text-[10px] uppercase tracking-wide text-white/40">{m.authorRole}</span>
                      <span className="text-[11px] text-white/35">{fmtDateTime(m.createdAt)}</span>
                      {m.editedAt && <span className="text-[10px] text-white/35">(edited)</span>}
                      {m.pinned && <Badge variant="outline" className="text-[9px] py-0 px-1 border-amber-400/40 text-amber-300">PINNED</Badge>}
                    </div>
                    <p className="text-sm text-white/90 whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                    {m.attachmentUrl && (
                      <MessageAttachment url={m.attachmentUrl} name={m.attachmentName} />
                    )}
                    {m.reactions.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {m.reactions.map(r => (
                          <button
                            key={r.emoji}
                            onClick={() => toggleReaction(m.id, r.emoji)}
                            className={`rounded-full border px-2 py-0.5 text-xs flex items-center gap-1 transition-colors ${
                              r.mine ? 'border-white/50 bg-white/15 text-white' : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/10'
                            }`}
                          >
                            <span>{r.emoji}</span>
                            <span className="tabular-nums text-[11px]">{r.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Hover toolbar */}
                <div className="hidden group-hover:flex items-center gap-0.5 absolute right-2 -top-2 rounded-md border border-white/15 bg-[#0e0e12] px-1 py-0.5 shadow-lg">
                  {QUICK_EMOJIS.map(em => (
                    <button key={em} onClick={() => toggleReaction(m.id, em)} className="px-1 py-0.5 text-xs hover:bg-white/10 rounded">
                      {em}
                    </button>
                  ))}
                  <button onClick={() => { setReplyTo(m); setEditingMsg(null) }} className="p-1 text-white/60 hover:text-white" title="Reply">
                    <Reply className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => togglePin(m.id)} className="p-1 text-white/60 hover:text-white" title="Pin / Unpin">
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  {me?.id === m.authorId && (
                    <button onClick={() => { setEditingMsg(m); setDraft(m.body); setReplyTo(null) }} className="p-1 text-white/60 hover:text-white" title="Edit">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {(me?.id === m.authorId || me?.isOwner) && (
                    <button onClick={() => deleteMessage(m.id)} className="p-1 text-white/60 hover:text-rose-400" title="Delete">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        {activeChannel && (
          <form onSubmit={sendMessage} className="p-2.5 sm:p-3 pb-[max(10px,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#121216] space-y-2 shrink-0">
            {(replyTo || editingMsg) && (
              <div className="flex items-center justify-between text-xs bg-white/5 border border-white/10 rounded px-2.5 py-1 text-white/70">
                <span className="truncate">
                  {editingMsg ? 'Editing message' : <>Replying to <strong>{replyTo?.authorName}</strong>: {replyTo?.body}</>}
                </span>
                <button type="button" onClick={() => { setReplyTo(null); setEditingMsg(null); if (editingMsg) setDraft('') }} className="hover:text-white">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_FILES}
                className="hidden"
                aria-label="Upload file"
                onChange={e => onPickFile(e.target.files?.[0] ?? null)}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={uploading || !!editingMsg}
                className="h-9 w-9 text-white/60 hover:text-white hover:bg-white/10 shrink-0"
                onClick={() => fileInputRef.current?.click()}
                title="Upload file"
                aria-label="Upload file"
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              </Button>
              <Textarea
                rows={1}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    sendMessage()
                  }
                }}
                placeholder={`Message ${activeChannel.kind === 'DM' ? activeChannel.name : `#${activeChannel.name}`}…`}
                className="min-h-[38px] max-h-32 resize-none bg-white/5 border-white/15 text-white placeholder:text-white/35 text-sm"
              />
              <Button type="submit" size="icon" disabled={sending || uploading || (!draft.trim() && !attachUrl.trim())} className="h-9 w-9 shrink-0 bg-white text-black hover:bg-white/85">
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
            {uploading && (
              <div className="space-y-1">
                <p className="text-[11px] text-white/65">Uploading… {uploadPct}%</p>
                <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuenow={uploadPct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-white transition-all duration-150" style={{ width: `${uploadPct}%` }} />
                </div>
              </div>
            )}
            {attachUrl && !uploading && (
              <div className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-white/80">
                <Paperclip className="h-3 w-3 shrink-0" />
                <span className="truncate max-w-[260px]">{attachName || 'Attachment'}</span>
                {attachSize !== null && <span className="text-white/45">{fmtSize(attachSize)}</span>}
                <button
                  type="button"
                  onClick={() => { setAttachUrl(''); setAttachName(''); setAttachSize(null) }}
                  className="text-white/55 hover:text-white ml-1"
                  aria-label="Remove attachment"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </form>
        )}
      </div>

      {/* ── 4. Members Sidebar (Desktop inline / Mobile slide-over) ──────── */}
      <div
        data-testid="galaxy-members-drawer"
        className={`fixed inset-y-0 right-0 z-40 w-[min(240px,80vw)] shrink-0 bg-[#101014] border-l border-white/10 flex flex-col overflow-y-auto px-3 py-3 space-y-4 shadow-2xl transition-transform duration-200 ease-out lg:static lg:z-auto lg:w-52 lg:translate-x-0 lg:shadow-none ${
          mobileMembersOpen ? 'translate-x-0' : 'translate-x-full'
        } ${showMembers ? 'lg:flex' : 'lg:hidden'}`}
      >
        <div className="flex items-center justify-between lg:hidden border-b border-white/10 pb-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/60">Members</p>
          <button
            type="button"
            onClick={() => setMobileMembersOpen(false)}
            aria-label="Close members"
            className="text-white/60 hover:text-white p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {[{ title: `Online — ${onlineMembers.length}`, list: onlineMembers, online: true }, { title: `Offline — ${offlineMembers.length}`, list: offlineMembers, online: false }].map(group => (
            <div key={group.title}>
              <p className="px-1.5 mb-2 text-[10px] font-semibold uppercase tracking-wider text-white/45">{group.title}</p>
              <div className="space-y-1">
                {group.list.map(m => (
                  <button
                    key={m.id}
                    disabled={m.id === me?.id}
                    onClick={() => openDm(m.id)}
                    title={m.id === me?.id ? 'You' : `Message ${m.name}`}
                    className={`w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-md text-left transition-colors ${m.id === me?.id ? 'cursor-default' : 'hover:bg-white/10'}`}
                  >
                    <div className="relative h-7 w-7 rounded-full bg-white/15 text-[11px] font-bold flex items-center justify-center shrink-0">
                      {m.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                      <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#101014] ${group.online ? 'bg-emerald-400' : 'bg-white/25'}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{m.name}</p>
                      <p className="text-[10px] text-white/45 truncate">{m.customStatus || m.roleLabel}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
      </div>

      {/* ── Modals ───────────────────────────────────────────────────────── */}
      <Dialog open={createServerOpen} onOpenChange={setCreateServerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a Galaxy Server</DialogTitle>
            <DialogDescription>Each server comes with its own text chat, voice room, and HD video / screen share room.</DialogDescription>
          </DialogHeader>
          <form onSubmit={createServer} className="space-y-4">
            <div className="space-y-1.5"><Label>Server name</Label><Input required value={newServerName} onChange={e => setNewServerName(e.target.value)} placeholder="e.g. Client — Saffron Table" /></div>
            <div className="space-y-1.5"><Label>Description</Label><Input value={newServerDesc} onChange={e => setNewServerDesc(e.target.value)} placeholder="Optional" /></div>
            <DialogFooter><Button type="submit">Create Server</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={discoverOpen} onOpenChange={setDiscoverOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Join a Server</DialogTitle>
            <DialogDescription>Enter an invite code or join an open workspace server.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <Input value={inviteCodeInput} onChange={e => setInviteCodeInput(e.target.value)} placeholder="Invite code e.g. AST-1A2B3C4D" className="font-mono" />
              <Button onClick={() => joinServer({ inviteCode: inviteCodeInput.trim() })} disabled={inviteCodeInput.trim().length < 4}>Join</Button>
            </div>
            {discover.length > 0 && (
              <div className="space-y-2 border-t pt-3">
                <p className="text-xs font-medium text-muted-foreground">Public servers</p>
                {discover.map(s => (
                  <div key={s.id} className="flex items-center justify-between gap-2 rounded border p-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{s.memberCount} members</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => joinServer({ serverId: s.id })}>Join</Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={createChannelOpen} onOpenChange={setCreateChannelOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Channel or Room</DialogTitle></DialogHeader>
          <form onSubmit={createChannel} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={newChannelKind} onValueChange={v => setNewChannelKind(v as 'TEXT' | 'VOICE' | 'VIDEO')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="TEXT">Text Channel (#)</SelectItem>
                  <SelectItem value="VOICE">Voice Room (Audio)</SelectItem>
                  <SelectItem value="VIDEO">Video &amp; Screen Share Room (HQ)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Name</Label><Input required value={newChannelName} onChange={e => setNewChannelName(e.target.value)} placeholder="e.g. color-grading" /></div>
            <div className="space-y-1.5"><Label>Topic</Label><Input value={newChannelTopic} onChange={e => setNewChannelTopic(e.target.value)} placeholder="Optional description" /></div>
            <DialogFooter><Button type="submit">Create</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite Code — {activeServer?.name}</DialogTitle>
            <DialogDescription>Share this code with any teammate inside ASTA Agency OS so they can join this server.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <Input readOnly value={activeServer?.inviteCode ?? ''} className="font-mono text-base" />
            <Button onClick={() => { navigator.clipboard.writeText(activeServer?.inviteCode ?? ''); toast({ title: 'Invite code copied' }) }}>
              <Copy className="h-4 w-4 mr-1" /> Copy
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={meetingModalOpen} onOpenChange={setMeetingModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Team Meeting</DialogTitle>
            <DialogDescription>Saved directly to the agency calendar and launchable inside ASTA&apos;s Galaxy.</DialogDescription>
          </DialogHeader>
          <form onSubmit={scheduleMeeting} className="space-y-3">
            <div className="space-y-1.5"><Label>Title</Label><Input required value={mtgTitle} onChange={e => setMtgTitle(e.target.value)} placeholder="e.g. Weekly Edit Review" /></div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5 col-span-1"><Label>Date</Label><Input type="date" required value={mtgDate} onChange={e => setMtgDate(e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Start</Label><Input type="time" required value={mtgStart} onChange={e => setMtgStart(e.target.value)} /></div>
              <div className="space-y-1.5"><Label>End</Label><Input type="time" required value={mtgEnd} onChange={e => setMtgEnd(e.target.value)} /></div>
            </div>
            <div className="space-y-1.5"><Label>Notes / Agenda</Label><Textarea rows={2} value={mtgNotes} onChange={e => setMtgNotes(e.target.value)} placeholder="Optional agenda" /></div>
            <DialogFooter><Button type="submit">Schedule</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
