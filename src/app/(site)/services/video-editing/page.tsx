import type { Metadata } from 'next'
import { site } from '@/lib/site-content'
import { DivisionDetail } from '@/components/site/division-detail'

export const metadata: Metadata = {
  title: 'Video Editing & Post-Production',
  description:
    'Editing of your existing footage, short-form and reels editing, colour grading, sound cleanup and mixing, subtitles and multi-format delivery — with structured revision rounds.',
  alternates: { canonical: '/services/video-editing' },
}

export default function VideoEditingPage() {
  return <DivisionDetail division={site.divisions[2]} />
}
