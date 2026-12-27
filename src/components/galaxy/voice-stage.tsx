'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/lib/client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Headphones, Maximize2, Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff, VolumeX,
} from 'lucide-react'

export interface VoiceParticipant {
  id: string
  employeeId: string
  employeeName: string
  employeeRole: string
  muted: boolean
  deafened: boolean
  videoOn: boolean
  screenSharing: boolean
}

type ScreenPreset = '720p30' | '1080p30' | '1080p60'

const SCREEN_PRESETS: Record<ScreenPreset, { width: number; height: number; frameRate: number; maxBitrate: number; label: string }> = {
  '720p30': { width: 1280, height: 720, frameRate: 30, maxBitrate: 2_500_000, label: '720p · 30fps' },
  '1080p30': { width: 1920, height: 1080, frameRate: 30, maxBitrate: 4_500_000, label: '1080p · 30fps' },
  '1080p60': { width: 1920, height: 1080, frameRate: 60, maxBitrate: 6_000_000, label: '1080p · 60fps HQ' },
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

export function VoiceStage({
  channelId,
  channelName,
  channelKind,
  meId,
  meName,
  meRole,
  onLeave,
  onParticipantsChange,
}: {
  channelId: string
  channelName: string
  channelKind: string
  meId: string
  meName: string
  meRole: string
  onLeave: () => void
  onParticipantsChange?: (ps: VoiceParticipant[]) => void
}) {
  const [participants, setParticipants] = useState<VoiceParticipant[]>([])
  const [muted, setMuted] = useState(false)
  const [deafened, setDeafened] = useState(false)
  const [videoOn, setVideoOn] = useState(false)
  const [screenSharing, setScreenSharing] = useState(false)
  const [preset, setPreset] = useState<ScreenPreset>('1080p60')
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({})

  const localAudioRef = useRef<MediaStream | null>(null)
  const localVideoRef = useRef<MediaStream | null>(null)
  const localScreenRef = useRef<MediaStream | null>(null)
  const localVideoEl = useRef<HTMLVideoElement | null>(null)
  const localScreenEl = useRef<HTMLVideoElement | null>(null)
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map())
  const stateRef = useRef({ muted: false, deafened: false, videoOn: false, screenSharing: false })
  const stageRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    stateRef.current = { muted, deafened, videoOn, screenSharing }
  }, [muted, deafened, videoOn, screenSharing])

  const buildLocalTracks = useCallback((): MediaStreamTrack[] => {
    const tracks: MediaStreamTrack[] = []
    localAudioRef.current?.getAudioTracks().forEach(t => tracks.push(t))
    localVideoRef.current?.getVideoTracks().forEach(t => tracks.push(t))
    localScreenRef.current?.getVideoTracks().forEach(t => tracks.push(t))
    return tracks
  }, [])

  const syncPeerTracks = useCallback(async (pc: RTCPeerConnection) => {
    const wanted = buildLocalTracks()
    const senders = pc.getSenders()
    for (const track of wanted) {
      const existing = senders.find(s => s.track && s.track.id === track.id)
      if (!existing) {
        const sender = pc.addTrack(track)
        if (track.kind === 'video' && localScreenRef.current?.getVideoTracks().includes(track)) {
          try {
            const p = sender.getParameters()
            if (!p.encodings || p.encodings.length === 0) p.encodings = [{}]
            p.encodings[0].maxBitrate = SCREEN_PRESETS[preset].maxBitrate
            await sender.setParameters(p)
          } catch { /* browser may ignore bitrate cap */ }
        }
      }
    }
    for (const s of senders) {
      if (s.track && !wanted.some(t => t.id === s.track?.id)) {
        try { pc.removeTrack(s) } catch { /* ignore */ }
      }
    }
  }, [buildLocalTracks, preset])

  const sendSignal = useCallback(async (toId: string, kind: 'offer' | 'answer' | 'ice', payload: unknown) => {
    await api('/api/galaxy/signal', {
      method: 'POST',
      body: { channelId, toId, kind, payload: JSON.stringify(payload) },
    }).catch(() => {})
  }, [channelId])

  const createPeer = useCallback((remoteId: string, isInitiator: boolean) => {
    let pc = peersRef.current.get(remoteId)
    if (pc) return pc
    pc = new RTCPeerConnection(RTC_CONFIG)
    peersRef.current.set(remoteId, pc)

    for (const t of buildLocalTracks()) pc.addTrack(t)

    pc.onicecandidate = e => {
      if (e.candidate) sendSignal(remoteId, 'ice', e.candidate)
    }
    pc.ontrack = e => {
      setRemoteStreams(prev => {
        const existing = prev[remoteId] ?? new MediaStream()
        if (!existing.getTracks().some(t => t.id === e.track.id)) {
          existing.addTrack(e.track)
        }
        return { ...prev, [remoteId]: existing }
      })
    }
    pc.onconnectionstatechange = () => {
      if (pc?.connectionState === 'failed' || pc?.connectionState === 'closed') {
        peersRef.current.delete(remoteId)
        setRemoteStreams(prev => {
          const next = { ...prev }
          delete next[remoteId]
          return next
        })
      }
    }

    if (isInitiator) {
      pc.createOffer()
        .then(offer => pc!.setLocalDescription(offer).then(() => sendSignal(remoteId, 'offer', offer)))
        .catch(() => {})
    }
    return pc
  }, [buildLocalTracks, sendSignal])

  const renegotiateAll = useCallback(async () => {
    for (const [remoteId, pc] of peersRef.current.entries()) {
      await syncPeerTracks(pc)
      try {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        await sendSignal(remoteId, 'offer', offer)
      } catch { /* ignore */ }
    }
  }, [sendSignal, syncPeerTracks])

  const syncServerState = useCallback(async (action: 'join' | 'heartbeat' | 'state') => {
    const res = await api<{ participants: VoiceParticipant[] }>('/api/galaxy/voice', {
      method: 'POST',
      body: { channelId, action, ...stateRef.current },
    })
    setParticipants(res.participants)
    onParticipantsChange?.(res.participants)

    // Initiate offers deterministically (higher employeeId initiates to prevent glare)
    const activeIds = new Set(res.participants.map(p => p.employeeId))
    for (const p of res.participants) {
      if (p.employeeId === meId) continue
      if (!peersRef.current.has(p.employeeId)) {
        const initiator = meId > p.employeeId
        createPeer(p.employeeId, initiator)
      }
    }
    for (const [rid, pc] of peersRef.current.entries()) {
      if (!activeIds.has(rid)) {
        pc.close()
        peersRef.current.delete(rid)
        setRemoteStreams(prev => {
          const next = { ...prev }
          delete next[rid]
          return next
        })
      }
    }
  }, [channelId, meId, createPeer, onParticipantsChange])

  // Initial media setup + join room + polling loop
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        })
        if (!alive) { mic.getTracks().forEach(t => t.stop()); return }
        localAudioRef.current = mic
      } catch {
        setError('Microphone permission blocked or unavailable — joined in listen-only mode.')
      }

      if (channelKind === 'VIDEO') {
        try {
          const cam = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
            audio: false,
          })
          if (!alive) { cam.getTracks().forEach(t => t.stop()); return }
          localVideoRef.current = cam
          if (localVideoEl.current) localVideoEl.current.srcObject = cam
          setVideoOn(true)
          stateRef.current = { ...stateRef.current, videoOn: true }
        } catch {
          setVideoOn(false)
          stateRef.current = { ...stateRef.current, videoOn: false }
        }
      }
      if (alive) await syncServerState('join').catch(() => {})
    })()

    const heartbeat = setInterval(() => {
      if (alive) syncServerState('heartbeat').catch(() => {})
    }, 5000)

    const sigPoll = setInterval(async () => {
      if (!alive) return
      try {
        const d = await api<{ signals: Array<{ fromId: string; kind: string; payload: string }> }>(`/api/galaxy/signal?channelId=${channelId}`)
        for (const s of d.signals) {
          const parsed = JSON.parse(s.payload)
          const pc = createPeer(s.fromId, false)
          if (s.kind === 'offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(parsed))
            const ans = await pc.createAnswer()
            await pc.setLocalDescription(ans)
            await sendSignal(s.fromId, 'answer', ans)
          } else if (s.kind === 'answer') {
            if (pc.signalingState !== 'stable') {
              await pc.setRemoteDescription(new RTCSessionDescription(parsed))
            }
          } else if (s.kind === 'ice') {
            await pc.addIceCandidate(new RTCIceCandidate(parsed)).catch(() => {})
          }
        }
      } catch { /* ignore transient poll failure */ }
    }, 1500)

    return () => {
      alive = false
      clearInterval(heartbeat)
      clearInterval(sigPoll)
      api('/api/galaxy/voice', { method: 'POST', body: { channelId, action: 'leave' } }).catch(() => {})
      for (const pc of peersRef.current.values()) pc.close()
      peersRef.current.clear()
      localAudioRef.current?.getTracks().forEach(t => t.stop())
      localVideoRef.current?.getTracks().forEach(t => t.stop())
      localScreenRef.current?.getTracks().forEach(t => t.stop())
    }
  }, [channelId, channelKind, createPeer, sendSignal, syncServerState])

  async function toggleMute() {
    const next = !muted
    setMuted(next)
    localAudioRef.current?.getAudioTracks().forEach(t => { t.enabled = !next })
    stateRef.current = { ...stateRef.current, muted: next }
    syncServerState('state').catch(() => {})
  }

  async function toggleDeafen() {
    const next = !deafened
    setDeafened(next)
    stateRef.current = { ...stateRef.current, deafened: next }
    syncServerState('state').catch(() => {})
  }

  async function toggleVideo() {
    if (videoOn) {
      localVideoRef.current?.getTracks().forEach(t => t.stop())
      localVideoRef.current = null
      if (localVideoEl.current) localVideoEl.current.srcObject = null
      setVideoOn(false)
      stateRef.current = { ...stateRef.current, videoOn: false }
      await renegotiateAll()
      syncServerState('state').catch(() => {})
      return
    }
    try {
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: false,
      })
      localVideoRef.current = cam
      if (localVideoEl.current) localVideoEl.current.srcObject = cam
      setVideoOn(true)
      setError(null)
      stateRef.current = { ...stateRef.current, videoOn: true }
      await renegotiateAll()
      syncServerState('state').catch(() => {})
    } catch {
      setError('Camera permission denied or no camera detected.')
    }
  }

  async function toggleScreenShare() {
    if (screenSharing) {
      localScreenRef.current?.getTracks().forEach(t => t.stop())
      localScreenRef.current = null
      if (localScreenEl.current) localScreenEl.current.srcObject = null
      setScreenSharing(false)
      stateRef.current = { ...stateRef.current, screenSharing: false }
      await renegotiateAll()
      syncServerState('state').catch(() => {})
      return
    }
    try {
      const cfg = SCREEN_PRESETS[preset]
      const screen = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: cfg.width, max: 3840 },
          height: { ideal: cfg.height, max: 2160 },
          frameRate: { ideal: cfg.frameRate, max: 60 },
        },
        audio: true,
      })
      const track = screen.getVideoTracks()[0]
      if (track && 'contentHint' in track) {
        try { (track as MediaStreamTrack & { contentHint: string }).contentHint = 'detail' } catch { /* ignore */ }
      }
      track.onended = () => {
        localScreenRef.current = null
        if (localScreenEl.current) localScreenEl.current.srcObject = null
        setScreenSharing(false)
        stateRef.current = { ...stateRef.current, screenSharing: false }
        renegotiateAll()
        syncServerState('state').catch(() => {})
      }
      localScreenRef.current = screen
      if (localScreenEl.current) localScreenEl.current.srcObject = screen
      setScreenSharing(true)
      setFocusedId('local-screen')
      setError(null)
      stateRef.current = { ...stateRef.current, screenSharing: true }
      await renegotiateAll()
      syncServerState('state').catch(() => {})
    } catch {
      setError('Screen sharing was cancelled or blocked by the browser.')
    }
  }

  function enterFullscreen() {
    stageRef.current?.requestFullscreen?.().catch(() => {})
  }

  const others = participants.filter(p => p.employeeId !== meId)

  return (
    <div ref={stageRef} className="bg-[#0d0d10] text-white flex flex-col border-b border-white/10">
      {/* Top status bar */}
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/40">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <p className="text-sm font-semibold truncate">{channelName}</p>
          <Badge variant="outline" className="border-white/20 text-white/75 text-[10px]">
            {participants.length || 1} connected
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Screen share quality"
            value={preset}
            onChange={e => setPreset(e.target.value as ScreenPreset)}
            className="bg-white/5 border border-white/15 rounded px-2 py-1 text-[11px] text-white/85 focus:outline-none"
          >
            {(Object.keys(SCREEN_PRESETS) as ScreenPreset[]).map(k => (
              <option key={k} value={k} className="bg-[#111] text-white">{SCREEN_PRESETS[k].label}</option>
            ))}
          </select>
          <Button size="icon" variant="ghost" className="h-7 w-7 text-white/70 hover:text-white hover:bg-white/10" onClick={enterFullscreen} title="Fullscreen">
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2 text-xs bg-amber-500/15 text-amber-200 border-b border-amber-500/20">
          {error}
        </div>
      )}

      {/* Stage grid */}
      <div className="p-3 sm:p-4 grid gap-2.5 sm:gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-h-[42svh] sm:max-h-[420px] overflow-y-auto">
        {screenSharing && (
          <div
            onClick={() => setFocusedId(focusedId === 'local-screen' ? null : 'local-screen')}
            className={`relative rounded-xl overflow-hidden border border-emerald-500/50 bg-black cursor-pointer aspect-video ${focusedId === 'local-screen' ? 'sm:col-span-2 lg:col-span-3 max-h-[340px]' : ''}`}
          >
            <video ref={localScreenEl} autoPlay muted playsInline className="w-full h-full object-contain" />
            <span className="absolute bottom-2 left-2 rounded bg-black/75 px-2 py-0.5 text-[11px] font-medium">
              Your Screen · {SCREEN_PRESETS[preset].label}
            </span>
          </div>
        )}

        {/* Self tile */}
        <div className="relative rounded-xl overflow-hidden border border-white/15 bg-[#17171c] aspect-video flex flex-col items-center justify-center">
          <video ref={localVideoEl} autoPlay muted playsInline className={`w-full h-full object-cover ${videoOn ? '' : 'hidden'}`} />
          {!videoOn && (
            <div className="flex flex-col items-center gap-2">
              <div className="h-14 w-14 rounded-full bg-white text-black font-bold text-lg flex items-center justify-center">
                {meName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <p className="text-xs text-white/60">{meRole}</p>
            </div>
          )}
          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px]">
            <span className="rounded bg-black/70 px-2 py-0.5 font-medium truncate">{meName} (You)</span>
            {muted && <MicOff className="h-3.5 w-3.5 text-rose-400" />}
          </div>
        </div>

        {/* Remote participants */}
        {others.map(p => (
          <RemoteTile
            key={p.employeeId}
            participant={p}
            stream={remoteStreams[p.employeeId]}
            deafened={deafened}
            focused={focusedId === p.employeeId}
            onClick={() => setFocusedId(focusedId === p.employeeId ? null : p.employeeId)}
          />
        ))}
      </div>

      {/* Controls dock */}
      <div className="px-4 py-3 border-t border-white/10 bg-black/50 flex flex-wrap items-center justify-center gap-2">
        <Button size="sm" variant={muted ? 'destructive' : 'secondary'} onClick={toggleMute} className="gap-1.5">
          {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {muted ? 'Unmute' : 'Mute'}
        </Button>
        <Button size="sm" variant={deafened ? 'destructive' : 'secondary'} onClick={toggleDeafen} className="gap-1.5">
          {deafened ? <VolumeX className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
          {deafened ? 'Undeafen' : 'Deafen'}
        </Button>
        <Button size="sm" variant={videoOn ? 'default' : 'secondary'} onClick={toggleVideo} className="gap-1.5">
          {videoOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
          {videoOn ? 'Stop Video' : 'Video'}
        </Button>
        <Button size="sm" variant={screenSharing ? 'default' : 'secondary'} onClick={toggleScreenShare} className="gap-1.5">
          <MonitorUp className="h-4 w-4" />
          {screenSharing ? 'Stop Share' : 'Share Screen HQ'}
        </Button>
        <Button size="sm" variant="destructive" onClick={onLeave} className="gap-1.5 ml-2">
          <PhoneOff className="h-4 w-4" /> Leave
        </Button>
      </div>
    </div>
  )
}

function RemoteTile({
  participant, stream, deafened, focused, onClick,
}: {
  participant: VoiceParticipant
  stream?: MediaStream
  deafened: boolean
  focused: boolean
  onClick: () => void
}) {
  const ref = useRef<HTMLVideoElement | null>(null)
  useEffect(() => {
    if (ref.current && stream) {
      ref.current.srcObject = stream
    }
  }, [stream])
  const hasVideo = Boolean(stream && stream.getVideoTracks().length > 0 && (participant.videoOn || participant.screenSharing))

  return (
    <div
      onClick={onClick}
      className={`relative rounded-xl overflow-hidden border border-white/15 bg-[#17171c] aspect-video flex flex-col items-center justify-center cursor-pointer ${focused ? 'sm:col-span-2 lg:col-span-3 max-h-[340px]' : ''}`}
    >
      <video ref={ref} autoPlay muted={deafened} playsInline className={`w-full h-full object-contain ${hasVideo ? '' : 'hidden'}`} />
      {!hasVideo && (
        <div className="flex flex-col items-center gap-2">
          <div className="h-14 w-14 rounded-full bg-white/15 text-white font-bold text-lg flex items-center justify-center">
            {participant.employeeName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
          </div>
          <p className="text-xs text-white/60">{participant.employeeRole}</p>
        </div>
      )}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px]">
        <span className="rounded bg-black/70 px-2 py-0.5 font-medium truncate">
          {participant.employeeName}{participant.screenSharing ? ' · Sharing Screen' : ''}
        </span>
        {participant.muted && <MicOff className="h-3.5 w-3.5 text-rose-400" />}
      </div>
    </div>
  )
}
