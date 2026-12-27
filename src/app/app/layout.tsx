import { Manrope, Playfair_Display } from 'next/font/google'
import { AppShell } from '@/components/app-shell'
import { DarkThemeSync } from '@/components/auth/dark-theme-sync'

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-manrope',
  display: 'swap',
})

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-asta-serif',
  display: 'swap',
})

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${manrope.variable} ${playfair.variable} asta-dark dark min-h-screen bg-[#080808] text-white`}>
      <DarkThemeSync />
      <AppShell>{children}</AppShell>
    </div>
  )
}
