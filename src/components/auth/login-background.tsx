'use client'

import styles from './login-design.module.css'

/**
 * Flowing monochrome dark SVG silk/paper edge waves + subtle ghost white ASTA monogram.
 * Pure lightweight SVG/CSS — zero WebGL, zero layout cost, pointer-events: none.
 */
export function LoginBackground() {
  return (
    <div className={styles.bgLayer} aria-hidden="true">
      {/* Subtle ghost white A monogram watermark */}
      <img
        src="/images/site/asta-logo-white.png"
        alt=""
        className={styles.ghostMark}
      />

      {/* Left obsidian & luminous silver-rimmed silk ribbon */}
      <svg
        className={styles.waveLeft}
        viewBox="0 0 900 1000"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="asta-wave-l1" x1="0%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#262629" stopOpacity="0.68" />
            <stop offset="50%" stopColor="#121214" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#080808" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id="asta-wave-l2" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.09" />
            <stop offset="50%" stopColor="#525257" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#080808" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="asta-wave-l-edge" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.52)" />
            <stop offset="55%" stopColor="rgba(255,255,255,0.18)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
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
          stroke="url(#asta-wave-l-edge)"
          strokeWidth="1.5"
          fill="none"
        />
        <path
          d="M 40 -10 C 210 135 160 325 315 495 C 450 645 535 795 795 1030"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
          fill="none"
        />
      </svg>

      {/* Soft sweeping mid dark ribbon */}
      <svg
        className={styles.waveMid}
        viewBox="0 0 1600 500"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="asta-wave-m" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1e1e21" stopOpacity="0.48" />
            <stop offset="50%" stopColor="#2c2c30" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0a0a0c" stopOpacity="0.42" />
          </linearGradient>
        </defs>
        <path
          d="M -60 290 C 260 120 560 390 920 260 C 1220 150 1400 90 1660 180 L 1660 540 L -60 540 Z"
          fill="url(#asta-wave-m)"
        />
        <path
          d="M -60 290 C 260 120 560 390 920 260 C 1220 150 1400 90 1660 180"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.2"
          fill="none"
        />
      </svg>

      {/* Right deep charcoal foreground fold with subtle white rim */}
      <svg
        className={styles.waveRight}
        viewBox="0 0 900 600"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="asta-wave-r1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#222225" stopOpacity="0.72" />
            <stop offset="55%" stopColor="#111113" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#080808" stopOpacity="0.96" />
          </linearGradient>
          <linearGradient id="asta-wave-r2" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#2a2a2e" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="asta-wave-r-edge" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.05)" />
            <stop offset="55%" stopColor="rgba(255,255,255,0.34)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.08)" />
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
          stroke="url(#asta-wave-r-edge)"
          strokeWidth="1.5"
          fill="none"
        />
      </svg>
    </div>
  )
}
