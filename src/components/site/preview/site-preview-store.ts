'use client'

/**
 * Site preview state — a lightweight zustand store (same pattern as the
 * configurator store) so any WORK card on the public site can open a live
 * in-site preview of a delivered website, without leaving the page.
 */
import { create } from 'zustand'

export interface SitePreviewTarget {
  title: string
  url: string
  /** false → the site blocks iframes; the modal shows an honest fallback view. */
  embeddable: boolean
  /** Optional category / division labels displayed in the preview header. */
  categoryLabel?: string
  divisionLabel?: string
  /** Screenshot fallback for non-embeddable sites (and while the iframe loads). */
  thumbUrl?: string | null
}

interface SitePreviewState {
  open: boolean
  target: SitePreviewTarget | null
  openPreview: (target: SitePreviewTarget) => void
  closePreview: () => void
}

export const useSitePreview = create<SitePreviewState>(set => ({
  open: false,
  target: null,
  openPreview: target => set({ open: true, target }),
  closePreview: () => set({ open: false, target: null }),
}))
