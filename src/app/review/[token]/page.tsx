'use client'

import { useEffect, useRef, useState, FormEvent } from 'react'
import { useParams } from 'next/navigation'
import { CheckCircle2, Clock, Download, ExternalLink, Lock, MessageSquare, RotateCcw, Loader2, ShieldAlert } from 'lucide-react'
import { formatTimecodeMs } from '@/lib/share-tokens-shared'

interface PublicReviewData {
  state: string
  expiresAt?: string
  message?: string
  deliverable?: {
    reference: string
    number: number
    title: string
    status: string
    lockedAt: string | null
    projectName: string
    clientName: string
  }
  version?: {
    versionNumber: number
    changeSummary: string | null
    reviewStatus: string
    createdAt: string
    playbackKind: 'stream' | 'embed' | 'link'
    playbackUrl: string
    comments: Array<{
      id: string
      authorName: string
      timecode: string | null
      body: string
      resolvedAt: string | null
      createdAt: string
    }>
  }
  canApprove?: boolean
  download?: { allowed: boolean; reason: string; url: string | null }
}

function parseTimecodeToSec(tc: string | null): number | null {
  if (!tc || !/^\d{2}:\d{2}$/.test(tc)) return null
  const [m, s] = tc.split(':').map(Number)
  return m * 60 + s
}

export default function PublicReviewPage() {
  const { token } = useParams<{ token: string }>()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [data, setData] = useState<PublicReviewData | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [clientName, setClientName] = useState('')
  const [commentBody, setCommentBody] = useState('')
  const [timecode, setTimecode] = useState('00:00')
  const [commentBusy, setCommentBusy] = useState(false)
  const [commentErr, setCommentErr] = useState<string | null>(null)

  const [decisionMode, setDecisionMode] = useState<'none' | 'approve' | 'revise'>('none')
  const [accepted, setAccepted] = useState(false)
  const [decisionNote, setDecisionNote] = useState('')
  const [decisionBusy, setDecisionBusy] = useState(false)
  const [decisionErr, setDecisionErr] = useState<string | null>(null)

  async function load() {
    try {
      const res = await fetch(`/api/public/review/${encodeURIComponent(token)}`, { cache: 'no-store' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setData({ state: json.state ?? 'ERROR', message: json.message ?? json.error ?? 'Review link unavailable.' })
        return
      }
      setData(json)
      setLoadErr(null)
    } catch {
      setLoadErr('Could not load this review link. Please check your connection.')
    }
  }

  useEffect(() => {
    load()
  }, [token])

  function captureTimecode() {
    if (videoRef.current) setTimecode(formatTimecodeMs(videoRef.current.currentTime))
  }

  function seekTo(tc: string | null) {
    const sec = parseTimecodeToSec(tc)
    if (sec !== null && videoRef.current) {
      videoRef.current.currentTime = sec
      videoRef.current.play().catch(() => {})
    }
  }

  async function submitComment(e: FormEvent) {
    e.preventDefault()
    setCommentBusy(true); setCommentErr(null)
    try {
      const res = await fetch(`/api/public/review/${encodeURIComponent(token)}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: clientName.trim(),
          timecode: /^\d{2}:\d{2}$/.test(timecode) ? timecode : undefined,
          body: commentBody.trim(),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Could not save comment')
      setCommentBody('')
      await load()
    } catch (err) {
      setCommentErr(err instanceof Error ? err.message : 'Error saving comment')
    } finally {
      setCommentBusy(false)
    }
  }

  async function submitDecision(e: FormEvent) {
    e.preventDefault()
    if (decisionMode === 'none') return
    setDecisionBusy(true); setDecisionErr(null)
    try {
      const res = await fetch(`/api/public/review/${encodeURIComponent(token)}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: decisionMode === 'approve' ? 'APPROVED' : 'REVISION_REQUESTED',
          clientName: clientName.trim(),
          accepted: decisionMode === 'approve' ? accepted : undefined,
          comment: decisionNote.trim() || undefined,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Action could not be completed')
      setDecisionMode('none')
      setDecisionNote('')
      setAccepted(false)
      await load()
    } catch (err) {
      setDecisionErr(err instanceof Error ? err.message : 'Error submitting decision')
    } finally {
      setDecisionBusy(false)
    }
  }

  if (loadErr) {
    return (
      <div className="min-h-screen bg-white text-black flex items-center justify-center p-6">
        <div className="max-w-md border border-black/15 p-8 text-center">
          <ShieldAlert className="h-8 w-8 mx-auto mb-3" />
          <h1 className="text-xl font-semibold">Connection Error</h1>
          <p className="mt-2 text-sm text-black/60">{loadErr}</p>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-white text-black flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-black/60" />
      </div>
    )
  }

  if (!data.deliverable || !data.version) {
    return (
      <div className="min-h-screen bg-white text-black flex items-center justify-center p-6">
        <div className="max-w-md border border-black/20 p-10 text-center space-y-3">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-black/50">ASTA AGENCY</p>
          <h1 className="text-2xl font-bold tracking-tight">
            {data.state === 'EXPIRED' ? 'Review link expired' : data.state === 'REVOKED' ? 'Review link revoked' : data.state === 'SUPERSEDED' ? 'Newer version available' : 'Link unavailable'}
          </h1>
          <p className="text-sm leading-relaxed text-black/60">{data.message}</p>
        </div>
      </div>
    )
  }

  const { deliverable, version, download } = data

  return (
    <div className="min-h-screen bg-white text-black">
      <header className="border-b border-black/15 bg-black text-white">
        <div className="mx-auto max-w-6xl px-5 py-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-white/55">ASTA AGENCY — Client Review</p>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl mt-0.5">{deliverable.title}</h1>
            <p className="text-xs text-white/60 mt-0.5">
              {deliverable.clientName} · {deliverable.projectName} · Version v{version.versionNumber} ({deliverable.reference})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="border border-white/25 px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em]">
              {deliverable.lockedAt ? 'Approved & Locked' : data.state.replaceAll('_', ' ')}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 grid gap-8 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-5">
          {/* Video player */}
          <div className="border border-black/15 bg-black aspect-video overflow-hidden flex items-center justify-center">
            {version.playbackKind === 'stream' ? (
              <video
                ref={videoRef}
                src={version.playbackUrl}
                controls
                controlsList="nodownload"
                playsInline
                onTimeUpdate={() => {
                  if (videoRef.current) setTimecode(formatTimecodeMs(videoRef.current.currentTime))
                }}
                className="w-full h-full object-contain"
              />
            ) : version.playbackKind === 'embed' ? (
              <iframe
                src={version.playbackUrl}
                title={deliverable.title}
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
                className="w-full h-full"
              />
            ) : (
              <a
                href={version.playbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-white px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-black hover:bg-white/90"
              >
                Open preview link <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>

          {version.changeSummary && (
            <div className="border border-black/10 p-4">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black/50">Version v{version.versionNumber} notes</p>
              <p className="mt-1.5 text-sm leading-relaxed text-black/80">{version.changeSummary}</p>
            </div>
          )}

          {/* Download gate */}
          <div className="border border-black/15 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              {download?.allowed ? (
                <Download className="h-4 w-4 mt-0.5 shrink-0" />
              ) : (
                <Lock className="h-4 w-4 mt-0.5 shrink-0 text-black/50" />
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em]">
                  {download?.allowed ? 'Download available' : 'Raw file download locked'}
                </p>
                <p className="text-xs text-black/60 mt-0.5">{download?.reason}</p>
              </div>
            </div>
            {download?.allowed && download.url && (
              <a
                href={download.url}
                className="inline-flex min-h-9 items-center gap-2 bg-black px-4 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-white hover:bg-black/85"
              >
                <Download className="h-3.5 w-3.5" /> Download v{version.versionNumber}
              </a>
            )}
          </div>

          {/* Client decision panel */}
          {data.canApprove && decisionMode === 'none' && (
            <div className="border-t-2 border-black pt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => { setDecisionMode('approve'); setDecisionErr(null) }}
                data-testid="review-open-approve"
                className="inline-flex min-h-11 items-center gap-2 bg-black px-6 text-xs font-semibold uppercase tracking-[0.16em] text-white hover:bg-black/85"
              >
                <CheckCircle2 className="h-4 w-4" /> Approve &amp; Lock
              </button>
              <button
                type="button"
                onClick={() => { setDecisionMode('revise'); setDecisionErr(null) }}
                data-testid="review-open-revise"
                className="inline-flex min-h-11 items-center gap-2 border border-black px-6 text-xs font-semibold uppercase tracking-[0.16em] text-black hover:bg-black/5"
              >
                <RotateCcw className="h-4 w-4" /> Request Changes
              </button>
            </div>
          )}

          {deliverable.lockedAt && (
            <div className="border border-black bg-black/[0.03] p-5 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-sm">This version has been approved and locked.</p>
                <p className="text-xs text-black/60 mt-1">No further edits will be applied to v{version.versionNumber} without a new approved scope.</p>
              </div>
            </div>
          )}

          {decisionMode !== 'none' && (
            <form onSubmit={submitDecision} className="border-2 border-black p-6 space-y-4">
              <h2 className="text-lg font-semibold">
                {decisionMode === 'approve' ? `Approve & Lock v${version.versionNumber}` : `Request Changes on v${version.versionNumber}`}
              </h2>
              {decisionErr && <p className="border border-black bg-black/5 p-3 text-xs text-black">{decisionErr}</p>}
              <div className="space-y-1.5">
                <label htmlFor="rev-name" className="text-xs font-semibold uppercase tracking-[0.14em] text-black/60">Your full name *</label>
                <input
                  id="rev-name"
                  required
                  value={clientName}
                  onChange={e => setClientName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full border border-black/30 px-3 py-2 text-sm focus:border-black focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="rev-note" className="text-xs font-semibold uppercase tracking-[0.14em] text-black/60">
                  {decisionMode === 'approve' ? 'Final note (optional)' : 'Describe the changes needed *'}
                </label>
                <textarea
                  id="rev-note"
                  rows={3}
                  required={decisionMode === 'revise'}
                  value={decisionNote}
                  onChange={e => setDecisionNote(e.target.value)}
                  placeholder={decisionMode === 'approve' ? 'Any closing notes…' : 'List the exact edits required…'}
                  className="w-full border border-black/30 px-3 py-2 text-sm focus:border-black focus:outline-none"
                />
              </div>
              {decisionMode === 'approve' && (
                <label className="flex items-start gap-2.5 text-sm">
                  <input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} className="mt-1 h-4 w-4 accent-black" />
                  <span>I confirm I am approving version <strong>v{version.versionNumber}</strong> of <strong>{deliverable.title}</strong> as final and locking this cut.</span>
                </label>
              )}
              <div className="flex gap-3 pt-1">
                <button
                  type="submit"
                  disabled={decisionBusy}
                  className="inline-flex min-h-10 items-center gap-2 bg-black px-5 text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-50"
                >
                  {decisionBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {decisionMode === 'approve' ? 'Confirm approval' : 'Submit revision request'}
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionMode('none')}
                  className="inline-flex min-h-10 items-center border border-black/25 px-4 text-xs font-semibold uppercase tracking-[0.14em] text-black/70 hover:text-black"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Timestamped comments */}
        <aside className="space-y-5">
          <div className="border-b-2 border-black pb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] flex items-center gap-2">
              <MessageSquare className="h-4 w-4" /> Timestamped Feedback
            </h2>
            <span className="text-xs font-mono text-black/50">{version.comments.length}</span>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {version.comments.length === 0 ? (
              <p className="text-sm text-black/50 border border-dashed border-black/20 p-5 text-center">
                No comments yet. Leave timestamped feedback below.
              </p>
            ) : (
              version.comments.map(c => (
                <div key={c.id} className="border border-black/15 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold">{c.authorName}</span>
                    {c.timecode && (
                      <button
                        type="button"
                        onClick={() => seekTo(c.timecode)}
                        className="inline-flex items-center gap-1 border border-black/25 px-2 py-0.5 font-mono text-[0.68rem] hover:bg-black hover:text-white transition-colors"
                      >
                        <Clock className="h-2.5 w-2.5" /> {c.timecode}
                      </button>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed text-black/80 whitespace-pre-wrap">{c.body}</p>
                </div>
              ))
            )}
          </div>

          {!['EXPIRED', 'REVOKED', 'SUPERSEDED'].includes(data.state) && (
            <form onSubmit={submitComment} className="border border-black/20 p-4 space-y-3">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-black/60">Add feedback</p>
              {commentErr && <p className="text-xs text-black border border-black/30 bg-black/5 p-2">{commentErr}</p>}
              <input
                required
                value={clientName}
                onChange={e => setClientName(e.target.value)}
                placeholder="Your name"
                className="w-full border border-black/25 px-3 py-2 text-sm focus:border-black focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <input
                  value={timecode}
                  onChange={e => setTimecode(e.target.value)}
                  pattern="\d{2}:\d{2}"
                  placeholder="00:00"
                  aria-label="Timestamp MM:SS"
                  className="w-24 border border-black/25 px-2.5 py-2 font-mono text-sm focus:border-black focus:outline-none"
                />
                {version.playbackKind === 'stream' && (
                  <button
                    type="button"
                    onClick={captureTimecode}
                    className="border border-black/25 px-3 py-2 text-[0.68rem] font-semibold uppercase tracking-[0.12em] hover:border-black"
                  >
                    Use current time
                  </button>
                )}
              </div>
              <textarea
                required
                rows={3}
                value={commentBody}
                onChange={e => setCommentBody(e.target.value)}
                placeholder="e.g. Please brighten this dish shot…"
                className="w-full border border-black/25 px-3 py-2 text-sm focus:border-black focus:outline-none"
              />
              <button
                type="submit"
                disabled={commentBusy}
                className="w-full inline-flex min-h-10 items-center justify-center gap-2 bg-black text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-50"
              >
                {commentBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Post comment
              </button>
            </form>
          )}
        </aside>
      </main>
    </div>
  )
}
