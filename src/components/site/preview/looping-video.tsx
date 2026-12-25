'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * LOOPING VIDEO — Instagram-style inline playback for the WORK section
 * ─────────────────────────────────────────────────────────────────────────────
 * · local/direct video files (mp4/webm/mov) → autoplay, MUTED (autoplay policy
 *   safe), loop, playsInline — it just keeps looping like a feed reel, silent
 *   until asked otherwise; sound toggle + IntersectionObserver pausing.
 * · social platform links (YouTube / Instagram / Vimeo — stored as their
 *   official embed player URLs) → rendered as an official embed iframe instead
 *   of a <video> tag, because those URLs are HTML players, not media files.
 * · prefers-reduced-motion: autoplay is off and a tap-to-play overlay shows
 *   instead (respects the visitor's motion setting, never hijacks audio).
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, Play } from 'lucide-react'
import { useReducedMotion } from 'framer-motion'
import { isEmbedUrl } from '@/lib/embeds'

export function LoopingVideo({
  src,
  title,
  poster,
  className,
}: {
  src: string
  title: string
  poster?: string | null
  className?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const reduced = useReducedMotion()
  const [muted, setMuted] = useState(true)
  const [paused, setPaused] = useState(false)
  const socialEmbed = isEmbedUrl(src)
  /** Natural aspect of the uploaded file (w/h) — the box snaps to the video's
   *  own ratio once metadata loads, so a 9:16 reel renders 9:16, a 1:1 render
   *  square, 21:9 renders cinema-wide. No cropping, no stretching. */
  const [naturalRatio, setNaturalRatio] = useState<number | null>(null)

  function onLoadedMetadata(e: React.SyntheticEvent<HTMLVideoElement>) {
    const v = e.currentTarget
    if (v.videoWidth && v.videoHeight) setNaturalRatio(v.videoWidth / v.videoHeight)
  }

  /* Race guard: a fast local file can finish loading metadata before React
   * hydration attaches onLoadedMetadata — read the dimensions on mount too. */
  useEffect(() => {
    const v = videoRef.current
    if (v && v.videoWidth && v.videoHeight) setNaturalRatio(v.videoWidth / v.videoHeight)
  }, [src])

  /* Pause off-screen so a wall of looping reels costs nothing when unseen. */
  useEffect(() => {
    const el = videoRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      entries => {
        for (const e of entries) {
          if (e.isIntersecting && !reduced && el.paused && !el.dataset.userPaused) el.play().catch(() => {})
          else if (!e.isIntersecting && !el.paused) el.pause()
          setPaused(el.paused)
        }
      },
      { threshold: 0.25 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [reduced])

  /* Social embed player (YouTube / Instagram / Vimeo) — official iframe. */
  if (socialEmbed) {
    return (
      <div className={className ?? 'relative h-full w-full'}>
        <iframe
          src={src}
          title={title}
          aria-label={`${title} — embedded video player`}
          className="h-full w-full border-0"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
        />
        <span className="mono-label pointer-events-none absolute left-4 top-4 z-10 inline-flex items-center gap-2 border border-white/25 bg-black/60 px-3 py-1.5 text-[0.58rem] text-white/85">
          <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
          Embedded video
        </span>
      </div>
    )
  }

  function toggleMute() {
    const el = videoRef.current
    if (!el) return
    el.muted = !el.muted
    setMuted(el.muted)
  }

  function togglePlay() {
    const el = videoRef.current
    if (!el) return
    if (el.paused) {
      delete el.dataset.userPaused
      el.play().catch(() => {})
    } else {
      el.dataset.userPaused = '1'
      el.pause()
    }
    setPaused(el.paused)
  }

  return (
    <div
      className={className ?? 'relative mx-auto w-full bg-black'}
      style={{
        // Box = the uploaded video's own ratio (16:9 placeholder until metadata
        // loads) — object-contain below keeps every pixel of the original frame.
        // maxWidth ties the box to the video's own shape (78vh budget), so a
        // portrait reel shows as a true centered 9:16 plate — no pillar bars.
        aspectRatio: String(naturalRatio ?? 16 / 9),
        maxWidth: naturalRatio ? `calc(78vh * ${naturalRatio})` : undefined,
        maxHeight: '78vh',
      }}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster ?? undefined}
        title={title}
        aria-label={`${title} — looping video preview, ${muted ? 'muted' : 'sound on'}`}
        muted
        loop
        autoPlay={!reduced}
        playsInline
        preload="metadata"
        controls={false}
        disablePictureInPicture
        onLoadedMetadata={onLoadedMetadata}
        className="h-full w-full object-contain"
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(videoRef.current?.paused ?? false)}
      />

      {/* sound toggle — Instagram-style, corner pill */}
      <button
        type="button"
        onClick={toggleMute}
        aria-label={muted ? `Unmute ${title}` : `Mute ${title}`}
        aria-pressed={!muted}
        data-testid="video-sound-toggle"
        className="absolute bottom-4 right-4 z-10 inline-flex min-h-11 items-center gap-2 border border-white/30 bg-black/60 px-3.5 py-2 text-white/90 backdrop-blur-sm transition-colors duration-300 hover:border-white hover:text-white"
      >
        {muted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
        <span className="mono-label text-[0.55rem]">{muted ? 'SOUND OFF' : 'SOUND ON'}</span>
      </button>

      {/* reduced-motion / paused fallback overlay */}
      {paused && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={`Play ${title}`}
          data-testid="video-play-overlay"
          className="absolute inset-0 z-[5] flex items-center justify-center bg-black/45 transition-colors duration-300 hover:bg-black/25"
        >
          <span className="flex h-14 w-14 items-center justify-center border border-white/70 bg-black/60 backdrop-blur-sm">
            <Play className="h-5 w-5 text-white" aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  )
}
