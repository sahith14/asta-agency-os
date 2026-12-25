import { z } from 'zod'

/**
 * The complete individual-video brief. Stored as JSON inside
 * CreativeBriefVersion.content — every video gets its own independent brief,
 * versioned on save. This is the single shape used by:
 *  · /api/video/deliverables/[id]/brief (save + approve)
 *  · the planner cards and the deliverable workspace UIs
 */
export const briefSchema = z.object({
  // Identity
  title: z.string().max(160).optional(),
  concept: z.string().max(4000).optional(),        // creative concept
  description: z.string().max(4000).optional(),     // video description
  objective: z.string().max(2000).optional(),
  targetAudience: z.string().max(2000).optional(),
  hook: z.string().max(2000).optional(),            // opening hook
  script: z.string().max(20000).optional(),          // complete script
  voiceover: z.string().max(4000).optional(),       // voiceover requirements
  shotList: z.string().max(8000).optional(),         // shot list
  cameraDirections: z.string().max(4000).optional(),
  locations: z.string().max(2000).optional(),       // required locations
  products: z.string().max(2000).optional(),        // required products / dishes
  talent: z.string().max(2000).optional(),          // talent requirements
  props: z.string().max(2000).optional(),
  referenceVideos: z.string().max(2000).optional(),  // links
  referenceImages: z.string().max(2000).optional(),
  musicDirection: z.string().max(2000).optional(),
  editingInstructions: z.string().max(4000).optional(),
  platform: z.string().max(80).optional(),
  aspectRatio: z.string().max(20).optional(),
  durationSec: z.number().int().min(1).max(3600).optional(),
  cta: z.string().max(1000).optional(),
})

export type BriefContent = z.infer<typeof briefSchema>

/** Human labels for the brief fields (planner/workspace forms). */
export const BRIEF_FIELDS: Array<{ key: keyof BriefContent; label: string; type: 'text' | 'textarea'; placeholder?: string }> = [
  { key: 'title', label: 'Video title', type: 'text', placeholder: 'e.g. Wood-fired pizza pull' },
  { key: 'concept', label: 'Creative concept', type: 'textarea', placeholder: 'The idea behind this video…' },
  { key: 'description', label: 'Video description', type: 'textarea' },
  { key: 'objective', label: 'Objective', type: 'textarea', placeholder: 'What this video should achieve…' },
  { key: 'targetAudience', label: 'Target audience', type: 'text' },
  { key: 'hook', label: 'Opening hook', type: 'textarea', placeholder: 'The first 3 seconds…' },
  { key: 'script', label: 'Complete script', type: 'textarea' },
  { key: 'voiceover', label: 'Voiceover requirements', type: 'textarea' },
  { key: 'shotList', label: 'Shot list', type: 'textarea', placeholder: 'One shot per line…' },
  { key: 'cameraDirections', label: 'Camera directions', type: 'textarea' },
  { key: 'locations', label: 'Required locations', type: 'text' },
  { key: 'products', label: 'Required products / dishes', type: 'text' },
  { key: 'talent', label: 'Talent requirements', type: 'text' },
  { key: 'props', label: 'Props', type: 'text' },
  { key: 'referenceVideos', label: 'Reference videos (links)', type: 'textarea' },
  { key: 'referenceImages', label: 'Reference images (links)', type: 'textarea' },
  { key: 'musicDirection', label: 'Music direction', type: 'textarea' },
  { key: 'editingInstructions', label: 'Editing instructions', type: 'textarea' },
  { key: 'platform', label: 'Platform', type: 'text', placeholder: 'Instagram Reels / YouTube…' },
  { key: 'aspectRatio', label: 'Aspect ratio', type: 'text', placeholder: '9:16, 1:1, 16:9…' },
  { key: 'cta', label: 'CTA', type: 'text', placeholder: 'Follow @… / Order now…' },
]
