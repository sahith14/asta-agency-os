'use client'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * FESTIVE HOME OVERLAY — homepage-only animated Christmas & New Year layer
 * ─────────────────────────────────────────────────────────────────────────────
 * Strictly decorative (`pointer-events: none`), GPU-friendly (single Canvas
 * for snowfall + golden atmospheric particles, CSS transform/opacity for
 * twinkling lights, halo glow, sleigh pass, and greeting).
 * Automatically pauses when tab is hidden and honors prefers-reduced-motion.
 */
import { useEffect, useRef, type CSSProperties } from 'react'
import { Great_Vibes } from 'next/font/google'
import { FESTIVE_CONFIG } from '@/lib/seasonal'
import styles from './festive-home-overlay.module.css'

const greatVibes = Great_Vibes({
  subsets: ['latin'],
  weight: ['400'],
  display: 'swap',
})

type Particle = {
  x: number
  y: number
  radius: number
  speedY: number
  drift: number
  phase: number
  baseOpacity: number
  gold: boolean
}

const RIDGE_BULBS: Array<{ cx: number; cy: number; r: number; delay: string }> = [
  { cx: 88, cy: 274, r: 2.2, delay: '0.2s' },
  { cx: 146, cy: 240, r: 2.5, delay: '0.8s' },
  { cx: 204, cy: 204, r: 2.1, delay: '1.5s' },
  { cx: 264, cy: 170, r: 2.6, delay: '0.4s' },
  { cx: 334, cy: 150, r: 2.3, delay: '1.1s' },
  { cx: 404, cy: 132, r: 2.7, delay: '1.9s' },
  { cx: 472, cy: 108, r: 2.2, delay: '0.6s' },
  { cx: 540, cy: 74, r: 2.5, delay: '1.3s' },
  { cx: 616, cy: 50, r: 2.1, delay: '2.1s' },
  { cx: 688, cy: 64, r: 2.6, delay: '0.9s' },
  { cx: 742, cy: 86, r: 2.0, delay: '1.7s' },
]

const TREE_LIGHTS: Array<{ cx: number; cy: number; r: number; delay: string }> = [
  { cx: 120, cy: 96, r: 2.4, delay: '0.2s' },
  { cx: 104, cy: 126, r: 2.6, delay: '0.9s' },
  { cx: 136, cy: 132, r: 2.1, delay: '1.6s' },
  { cx: 92, cy: 162, r: 2.8, delay: '0.4s' },
  { cx: 122, cy: 166, r: 2.2, delay: '1.2s' },
  { cx: 150, cy: 170, r: 2.6, delay: '2.0s' },
  { cx: 76, cy: 198, r: 2.8, delay: '0.7s' },
  { cx: 112, cy: 204, r: 2.4, delay: '1.4s' },
  { cx: 140, cy: 208, r: 2.7, delay: '0.1s' },
  { cx: 168, cy: 214, r: 2.2, delay: '1.8s' },
  { cx: 68, cy: 234, r: 2.6, delay: '1.0s' },
  { cx: 102, cy: 238, r: 3.0, delay: '0.3s' },
  { cx: 134, cy: 242, r: 2.3, delay: '1.7s' },
  { cx: 166, cy: 240, r: 2.6, delay: '0.6s' },
  { cx: 186, cy: 246, r: 2.1, delay: '2.2s' },
]

const RAY_ANGLES = Array.from({ length: 16 }, (_, index) => index * 22.5)
const SPARK_OFFSETS: Array<{ x: string; y: string; delay: string }> = [
  { x: '-22px', y: '-14px', delay: '0.18s' },
  { x: '24px', y: '-12px', delay: '0.26s' },
  { x: '-16px', y: '18px', delay: '0.32s' },
  { x: '18px', y: '16px', delay: '0.22s' },
]

function Firework({ className }: { className: string }) {
  return (
    <div className={`${styles.firework} ${className}`} aria-hidden="true">
      <span className={styles.fireworkCore} />
      {RAY_ANGLES.map((angle, index) => (
        <span
          key={angle}
          className={styles.fireworkRay}
          style={
            {
              '--angle': `${angle}deg`,
              '--ray-delay': `${index * 0.018}s`,
            } as CSSProperties
          }
        />
      ))}
      {SPARK_OFFSETS.map((s, index) => (
        <span
          key={index}
          className={styles.fireworkSpark}
          style={
            {
              '--tx': s.x,
              '--ty': s.y,
              '--spark-delay': s.delay,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}

function SnowflakeGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round">
      <path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1" />
      <path d="M12 5.5l-2 2M12 5.5l2 2M12 18.5l-2-2M12 18.5l2-2M5.5 12l2-2M5.5 12l2 2M18.5 12l-2-2M18.5 12l-2 2" />
    </svg>
  )
}

export function FestiveHomeOverlay() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0
    let height = 0
    let particles: Particle[] = []
    let raf = 0
    let running = false
    let inView = true

    function spawnParticles() {
      const snowCount = width < 640 ? 28 : width < 1024 ? 50 : 74
      const goldCount = width < 640 ? 8 : width < 1024 ? 14 : 20

      const snow: Particle[] = Array.from({ length: snowCount }, () => {
        // Keep left headline zone sparser & softer for crisp readability
        const biasRight = Math.random() < 0.65
        const x = biasRight
          ? width * (0.36 + Math.random() * 0.64)
          : Math.random() * width * 0.42
        const inTextZone = x < width * 0.36
        return {
          x,
          y: Math.random() * height,
          radius: Math.random() * 2.1 + 0.55,
          speedY: Math.random() * 0.58 + 0.24,
          drift: Math.random() * 0.38 + 0.08,
          phase: Math.random() * Math.PI * 2,
          baseOpacity: inTextZone
            ? Math.random() * 0.22 + 0.08
            : Math.random() * 0.52 + 0.16,
          gold: false,
        }
      })

      const gold: Particle[] = Array.from({ length: goldCount }, () => ({
        x: width * (0.42 + Math.random() * 0.56),
        y: height * (0.28 + Math.random() * 0.68),
        radius: Math.random() * 2.0 + 0.8,
        speedY: -(Math.random() * 0.22 + 0.06),
        drift: Math.random() * 0.28 + 0.08,
        phase: Math.random() * Math.PI * 2,
        baseOpacity: Math.random() * 0.48 + 0.2,
        gold: true,
      }))

      particles = [...snow, ...gold]
    }

    function resize() {
      if (!canvas || !ctx) return
      const rect = canvas.getBoundingClientRect()
      width = rect.width
      height = rect.height
      if (width <= 0 || height <= 0) return

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      spawnParticles()
      draw(false)
    }

    function draw(animate: boolean) {
      if (!ctx) return
      ctx.clearRect(0, 0, width, height)

      // Batch snow in a single fill path for minimal canvas state switches
      ctx.beginPath()
      ctx.fillStyle = 'rgba(244, 242, 236, 0.42)'
      for (const p of particles) {
        if (animate) {
          p.y += p.speedY
          p.phase += p.gold ? 0.022 : 0.011
          p.x += Math.sin(p.phase) * p.drift

          if (!p.gold && p.y > height + 6) {
            p.y = -6
            p.x = Math.random() * width
          } else if (p.gold && p.y < height * 0.12) {
            p.y = height * 0.94
            p.x = width * (0.45 + Math.random() * 0.53)
          }

          if (p.x < -6) p.x = width + 6
          if (p.x > width + 6) p.x = -6
        }

        if (!p.gold) {
          ctx.moveTo(p.x + p.radius, p.y)
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
        }
      }
      ctx.fill()

      // Subtle champagne-gold motes
      for (const p of particles) {
        if (!p.gold) continue
        const twinkle = 0.55 + 0.45 * Math.sin(p.phase * 1.9)
        const alpha = Math.max(0.08, Math.min(0.92, p.baseOpacity * twinkle))
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(246, 212, 140, ${alpha})`
        ctx.fill()
      }
    }

    function tick() {
      if (!running || document.hidden || !inView) {
        running = false
        return
      }
      draw(true)
      raf = window.requestAnimationFrame(tick)
    }

    function start() {
      if (running || document.hidden || !inView || motionMq.matches) return
      running = true
      raf = window.requestAnimationFrame(tick)
    }

    function stop() {
      running = false
      window.cancelAnimationFrame(raf)
    }

    const onVisibility = () => {
      if (document.hidden || !inView) stop()
      else if (motionMq.matches) draw(false)
      else start()
    }

    const onMotionChange = () => {
      if (motionMq.matches) {
        stop()
        draw(false)
      } else {
        start()
      }
    }

    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    // Pause canvas loop automatically once user scrolls past the hero
    const io = new IntersectionObserver(entries => {
      inView = entries[0]?.isIntersecting ?? true
      if (inView) start()
      else stop()
    })
    io.observe(canvas)
    document.addEventListener('visibilitychange', onVisibility)
    motionMq.addEventListener('change', onMotionChange)
    resize()
    if (!motionMq.matches) start()

    return () => {
      stop()
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      motionMq.removeEventListener('change', onMotionChange)
    }
  }, [])

  return (
    <div className={styles.overlay} data-testid="festive-home-overlay" aria-hidden="true">
      {/* A & F. Falling snowfall + floating champagne-gold particles */}
      <canvas ref={canvasRef} className={styles.snowCanvas} />

      {/* Warm champagne glow & breathing eclipse halo */}
      <div className={styles.goldenAtmosphere} />
      <div className={styles.haloAura} />

      {/* C. Animated twinkle sparkles aligned with the mountain ridge fairy lights */}
      <svg className={styles.ridgeSvg} viewBox="0 0 800 320" fill="none" preserveAspectRatio="none">
        {RIDGE_BULBS.map((b, i) => (
          <circle
            key={i}
            cx={b.cx}
            cy={b.cy}
            r={b.r}
            fill="#ffe19e"
            className={styles.ridgeBulb}
            style={{ animationDelay: b.delay }}
          />
        ))}
      </svg>

      {/* B. Twinkling lights & shining star overlaid on the photorealistic tree */}
      <svg className={styles.treeOverlay} viewBox="0 0 240 300" fill="none">
        <g transform="translate(122, 46)">
          <path
            d="M 0 -22 L 3 -3 L 22 0 L 3 3 L 0 22 L -3 3 L -22 0 L -3 -3 Z"
            fill="rgba(255, 232, 172, 0.45)"
            className={styles.treeStarFlare}
          />
          <path
            d="M 0 -13 L 3.8 -3.8 L 13 0 L 3.8 3.8 L 0 13 L -3.8 3.8 L -13 0 L -3.8 -3.8 Z"
            fill="#fff1c7"
            className={styles.treeStar}
          />
        </g>
        {TREE_LIGHTS.map((l, i) => (
          <circle
            key={i}
            cx={l.cx}
            cy={l.cy}
            r={l.r}
            fill={i % 2 === 0 ? '#ffe7ac' : '#ecc172'}
            className={styles.treeBulb}
            style={{ animationDelay: l.delay }}
          />
        ))}
      </svg>

      {/* D. Animated Santa sleigh silhouette + subtle golden wake */}
      <div className={styles.sleighLayer}>
        <svg viewBox="0 0 900 220" className="h-full w-full overflow-visible" fill="none">
          <path
            d="M -40 165 Q 240 60 540 52 T 920 18"
            stroke="#f5d18c"
            strokeWidth="2"
            strokeLinecap="round"
            className={styles.sleighWake}
          />
        </svg>
        <div className={styles.sleighMover}>
          <svg viewBox="0 0 180 56" fill="none" className="w-full">
            {/* Reins */}
            <path d="M 52 24 Q 78 27 104 24" stroke="#ecc984" strokeWidth="1" opacity="0.8" />
            {/* Sleigh runner & body */}
            <path
              d="M 8 42 Q 16 48 34 45 L 54 44 Q 60 44 62 39"
              stroke="#ecc984"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path d="M 18 28 L 52 28 L 48 43 L 22 43 Z" fill="#0d0d10" stroke="#f0d399" strokeWidth="1.2" />
            {/* Santa silhouette */}
            <circle cx="34" cy="20" r="4.5" fill="#0d0d10" stroke="#f0d399" strokeWidth="1" />
            <path d="M 28 17 Q 34 10 40 16" stroke="#c84b41" strokeWidth="2.2" strokeLinecap="round" />
            {/* Two slender reindeer silhouettes */}
            <path
              d="M 96 29 C 102 22 114 22 119 28 L 124 20 L 129 22 M 100 30 L 97 39 M 114 29 L 117 38 M 123 19 L 121 13 M 125 19 L 129 14"
              stroke="#14110f"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 96 29 C 102 22 114 22 119 28 L 124 20 L 129 22"
              stroke="#f2d398"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <path
              d="M 136 27 C 142 20 154 20 159 26 L 164 18 L 169 20 M 140 28 L 137 37 M 154 27 L 157 36 M 163 17 L 161 11 M 165 17 L 169 12"
              stroke="#14110f"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 136 27 C 142 20 154 20 159 26 L 164 18 L 169 20"
              stroke="#f2d398"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      {/* Subtle delicate snowflake accents */}
      <span className={`${styles.snowflakeAccent} ${styles.flakeOne}`}>
        <SnowflakeGlyph size={17} />
      </span>
      <span className={`${styles.snowflakeAccent} ${styles.flakeTwo}`}>
        <SnowflakeGlyph size={15} />
      </span>
      <span className={`${styles.snowflakeAccent} ${styles.flakeThree}`}>
        <SnowflakeGlyph size={16} />
      </span>

      {/* New Year 2027 subtle fireworks layer — sits behind greeting text */}
      <div className={styles.fireworksLayer} data-testid="newyear-fireworks" aria-hidden="true">
        <Firework className={styles.fireworkGold} />
        <Firework className={styles.fireworkPink} />
        <Firework className={styles.fireworkBlue} />
        <Firework className={styles.fireworkPurple} />
        <Firework className={styles.fireworkRose} />
      </div>

      {/* G. Tasteful script greeting */}
      <div className={styles.greeting}>
        <div className={styles.greetingAccentRow}>
          <svg width="20" height="14" viewBox="0 0 24 16" fill="none" className={styles.greetingSparkle}>
            <path d="M 3 13 Q 11 1 20 10 L 18 13 Z" fill="#c1433a" />
            <rect x="2" y="12" width="18" height="2.6" rx="1.3" fill="#f5efe2" />
            <circle cx="21" cy="10.5" r="2" fill="#f5efe2" />
          </svg>
        </div>
        <p className={`${styles.greetingScript} ${greatVibes.className}`}>
          {FESTIVE_CONFIG.greetingTop}
        </p>
        <div className={styles.greetingSubRow}>
          <span className={styles.greetingLine} />
          <span className={styles.greetingNewYear}>{FESTIVE_CONFIG.greetingBottom}</span>
          <span className={`${styles.greetingLine} ${styles.greetingLineRight}`} />
        </div>
      </div>
    </div>
  )
}
