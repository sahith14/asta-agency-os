'use client'

import styles from './login-design.module.css'

/**
 * Flowing grayscale SVG fabric/paper edge waves + faint ghost ASTA monogram.
 * Pure lightweight SVG/CSS — zero WebGL, zero layout cost, pointer-events: none.
 */
export function LoginBackground() {
  return (
    <div className={styles.bgLayer} aria-hidden="true">
      {/* Subtle ghost A monogram watermark on the right */}
      <img
        src="/brand/asta-monogram-black.png"
        alt=""
        className={styles.ghostMark}
      />

      {/* Left charcoal & obsidian silk ribbon */}
      <svg
        className={styles.waveLeft}
        viewBox="0 0 900 1000"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="asta-wave-l1" x1="0%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#17171a" stopOpacity="0.96" />
            <stop offset="55%" stopColor="#3a3a40" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#b9b7b2" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="asta-wave-l2" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#dad8d3" stopOpacity="0.65" />
            <stop offset="52%" stopColor="#8d8b87" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#f4f3ef" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <path
          d="M -40 -20 C 190 120 140 310 290 480 C 430 640 520 790 790 1040 L -40 1040 Z"
          fill="url(#asta-wave-l2)"
        />
        <path
          d="M -40 90 C 150 220 120 420 260 610 C 370 760 440 880 560 1040 L -40 1040 Z"
          fill="url(#asta-wave-l1)"
        />
        <path
          d="M -20 88 C 165 215 130 415 268 606 C 378 756 445 876 565 1035"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="2"
          fill="none"
        />
      </svg>

      {/* Soft sweeping mid grayscale wave */}
      <svg
        className={styles.waveMid}
        viewBox="0 0 1600 500"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="asta-wave-m" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e6e4df" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#cac8c2" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#dedcd7" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        <path
          d="M -60 290 C 260 120 560 390 920 260 C 1220 150 1400 90 1660 180 L 1660 540 L -60 540 Z"
          fill="url(#asta-wave-m)"
        />
      </svg>

      {/* Right deep obsidian foreground fold */}
      <svg
        className={styles.waveRight}
        viewBox="0 0 900 600"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="asta-wave-r1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#35353a" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#1c1c20" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#09090b" stopOpacity="1" />
          </linearGradient>
          <linearGradient id="asta-wave-r2" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#b5b3ae" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#4c4c52" stopOpacity="0.25" />
          </linearGradient>
        </defs>
        <path
          d="M 110 620 C 310 380 560 260 940 220 L 940 620 Z"
          fill="url(#asta-wave-r2)"
        />
        <path
          d="M 180 620 C 380 410 610 290 940 265 L 940 620 Z"
          fill="url(#asta-wave-r1)"
        />
        <path
          d="M 182 618 C 382 412 612 292 940 267"
          stroke="rgba(255,255,255,0.42)"
          strokeWidth="1.5"
          fill="none"
        />
      </svg>
    </div>
  )
}
