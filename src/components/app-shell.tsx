'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { api, setStoredToken, ROLE_LABELS } from '@/lib/client'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from '@/components/ui/sheet'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { CurrencyToggle } from '@/components/currency-toggle'
import {
  LayoutDashboard, Users, UserCircle, Briefcase, Clapperboard, Package, Film, CalendarDays,
  ListChecks, Wallet, BarChart3, Bell, Settings, Search, Menu, LogOut, ScrollText,
  Wrench, MonitorSmartphone, Loader2, Images, PenLine, MessageSquare, Inbox, Tag, FileText, Sparkles, MessageCircle, ChevronDown,
} from 'lucide-react'

export interface Me {
  userId?: string
  name: string
  email: string
  role: string
  roles?: string[]
  userType: string
  clientId: string | null
  mustChangePassword: boolean
}

// ── role group shorthands for nav visibility (multi-role: any held role grants) ──
const ALL = '*'
const LEADERSHIP = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN']
const MANAGERS = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'PRODUCTION_COORDINATOR']
const PRODUCTION = [...MANAGERS, 'DOP', 'PHOTOGRAPHER', 'VIDEOGRAPHER', 'CAMERA_OPERATOR', 'ASSISTANT_CAMERA', 'LIGHTING_TECHNICIAN', 'PRODUCTION_ASSISTANT']
const POST = [...MANAGERS, 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'VIDEO_EDITOR', 'ASSISTANT_VIDEO_EDITOR', 'MOTION_GRAPHICS_ARTIST', 'COLOUR_GRADING_ARTIST', 'SOUND_DESIGNER']
const QC = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'QC_REVIEWER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR']
const SOCIAL = [...MANAGERS, 'SOCIAL_MEDIA_MANAGER', 'SOCIAL_MEDIA_EXECUTIVE', 'COMMUNITY_MANAGER']
const FINANCE = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'FINANCE_MANAGER', 'SUPPORT_FINANCE', 'ACCOUNTANT', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER']

const NAV: Array<{ section: string; items: Array<{ href: string; label: string; icon: React.ComponentType<{ className?: string }>; roles: string[] }> }> = [
  {
    section: 'General',
    items: [
      { href: '/app', label: 'Overview', icon: LayoutDashboard, roles: [ALL] },
      { href: '/app/galaxy', label: "ASTA's Galaxy", icon: Sparkles, roles: [ALL] },
      { href: '/app/enquiries', label: 'Enquiries', icon: Inbox, roles: ['OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER'] },
      { href: '/app/proposals', label: 'Proposals', icon: FileText, roles: ['OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER'] },
      { href: '/app/clients', label: 'Clients', icon: Users, roles: [...MANAGERS, 'FINANCE_MANAGER', 'SUPPORT_FINANCE', 'ACCOUNTANT', 'CONTENT_MANAGER', 'CREATIVE_DIRECTOR'] },
      { href: '/app/contacts', label: 'Contacts', icon: UserCircle, roles: ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'PRODUCTION_COORDINATOR', 'CONTENT_MANAGER', 'FINANCE_MANAGER', 'SUPPORT_FINANCE'] },
      { href: '/app/team', label: 'Team', icon: Briefcase, roles: [...LEADERSHIP, 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER'] },
      { href: '/app/calendar', label: 'Calendar', icon: CalendarDays, roles: [ALL] },
      { href: '/app/tasks', label: 'Tasks', icon: ListChecks, roles: [ALL] },
    ],
  },
  {
    section: 'Video Production',
    items: [
      { href: '/app/video', label: 'Video Dashboard', icon: Clapperboard, roles: [ALL] },
      { href: '/app/video/projects', label: 'Monthly Plans', icon: Film, roles: [ALL] },
      { href: '/app/video/planner', label: 'Content Planner', icon: PenLine, roles: [...MANAGERS, 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'CONTENT_STRATEGIST', 'LEAD_SCRIPTWRITER'] },
      { href: '/app/video/packages', label: 'Packages', icon: Package, roles: [ALL] },
      { href: '/app/video/deliverables', label: 'Videos', icon: Film, roles: [ALL] },
      { href: '/app/video/shoots', label: 'Shoot Calendar', icon: CalendarDays, roles: PRODUCTION },
      { href: '/app/video/qc', label: 'QC Review', icon: ListChecks, roles: QC },
      { href: '/app/video/editing-queue', label: 'Editing Queue', icon: ListChecks, roles: POST },
      { href: '/app/social', label: 'Social Workspace', icon: MessageSquare, roles: SOCIAL },
      { href: '/app/video/equipment', label: 'Equipment', icon: Wrench, roles: ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'PRODUCTION_COORDINATOR', 'DOP', 'VIDEOGRAPHER', 'PHOTOGRAPHER'] },
      { href: '/app/video/media', label: 'Media Library', icon: Images, roles: [...MANAGERS, 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'VIDEO_EDITOR', 'DOP', 'VIDEOGRAPHER', 'PHOTOGRAPHER'] },
    ],
  },
  {
    section: 'Website Agency',
    items: [
      { href: '/app/projects', label: 'Website Projects', icon: MonitorSmartphone, roles: [...MANAGERS, 'WEB_DEVELOPER'] },
    ],
  },
  {
    section: 'Business',
    items: [
      { href: '/app/finance', label: 'Finance', icon: Wallet, roles: ['OWNER', 'AGENCY_ADMIN', 'FINANCE_MANAGER', 'SUPPORT_FINANCE', 'ACCOUNTANT'] },
      { href: '/app/whatsapp', label: 'WhatsApp', icon: MessageCircle, roles: ['OWNER', 'AGENCY_ADMIN', 'FINANCE_MANAGER'] },
      { href: '/app/reports', label: 'Reports', icon: BarChart3, roles: [...FINANCE, 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER'] },
      { href: '/app/notifications', label: 'Notifications', icon: Bell, roles: [ALL] },
      { href: '/app/audit', label: 'Audit Log', icon: ScrollText, roles: ['OWNER', 'AGENCY_ADMIN'] },
      { href: '/app/portfolio', label: 'Site Portfolio', icon: Images, roles: ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'] },
      { href: '/app/pricing', label: 'Public Pricing', icon: Tag, roles: ['OWNER', 'AGENCY_ADMIN'] },
      { href: '/app/settings', label: 'Settings', icon: Settings, roles: ['OWNER', 'AGENCY_ADMIN'] },
    ],
  },
]

type SearchResult = { type: string; id: string; title: string; subtitle: string; href: string }

function SidebarBrand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      href="/app"
      onClick={onNavigate}
      className="flex items-center gap-2.5 px-5 h-16 shrink-0 border-b border-[#1c1c1c]"
    >
      <img
        src="/images/site/asta-logo-white.png"
        alt="ASTA"
        className="h-6 w-auto object-contain shrink-0"
      />
      <span className="text-[1.05rem] font-semibold tracking-[-0.02em] text-white">AgencyOS</span>
    </Link>
  )
}

function SidebarFooterCard() {
  return (
    <div className="p-3 shrink-0 border-t border-[#1c1c1c]">
      <div className="relative overflow-hidden rounded-xl border border-[#292929] bg-[#111111] px-3.5 py-3 flex items-center gap-3">
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-40"
          viewBox="0 0 220 64"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M-10 48 C 40 28, 120 62, 230 22 L 230 70 L -10 70 Z" fill="rgba(255,255,255,0.04)" />
          <path d="M-10 48 C 40 28, 120 62, 230 22" stroke="rgba(255,255,255,0.18)" strokeWidth="1" fill="none" />
        </svg>
        <img
          src="/images/site/asta-logo-white.png"
          alt="ASTA"
          className="relative z-10 h-6 w-auto object-contain shrink-0"
        />
        <div className="relative z-10 min-w-0 leading-tight">
          <p className="text-xs font-semibold text-white truncate">ASTA AgencyOS</p>
          <p className="text-[11px] text-[#737373]">v2.0</p>
        </div>
      </div>
    </div>
  )
}

function NavLinks({ sections, pathname, onNavigate }: {
  sections: Array<{ section: string; items: Array<{ href: string; label: string; icon: React.ComponentType<{ className?: string }> }> }>
  pathname: string
  onNavigate?: () => void
}) {
  return (
    <nav aria-label="Main navigation" className="flex flex-col gap-5 px-3 py-4">
      {sections.map(({ section, items }) => (
        <div key={section}>
          {section !== 'General' && (
            <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#737373]">{section}</p>
          )}
          <div className="flex flex-col gap-1">
            {items.map(item => {
              const active = item.href === '/app' || item.href === '/app/video'
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(item.href + '/')
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all duration-150',
                    active
                      ? 'bg-white text-black font-semibold shadow-[0_1px_12px_rgba(255,255,255,0.12)]'
                      : 'text-[#A3A3A3] hover:bg-[#202020] hover:text-white',
                  )}
                >
                  <item.icon className={cn('h-4 w-4 shrink-0', active ? 'text-black' : 'text-[#8c8c8c]')} />
                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </nav>
  )
}

export function useMe() {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    api<{ user: Me }>('/api/auth/me')
      .then(d => setMe(d.user))
      .catch(() => setMe(null))
      .finally(() => setLoading(false))
  }, [])
  return { me, loading }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { me, loading } = useMe()
  const router = useRouter()
  const pathname = usePathname()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [unread, setUnread] = useState(0)
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (!me) return
    api<{ unreadCount: number }>('/api/notifications?unread=true').then(d => setUnread(d.unreadCount)).catch(() => {})
  }, [me, pathname])

  useEffect(() => {
    const q = search.trim()
    const t = setTimeout(() => {
      if (q.length < 2) { setResults([]); return }
      api<{ results: SearchResult[] }>(`/api/search?q=${encodeURIComponent(q)}`)
        .then(d => setResults(d.results)).catch(() => setResults([]))
    }, 250)
    return () => clearTimeout(t)
  }, [search])

  // Keyboard shortcut Cmd/Ctrl + K focuses global search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const logout = useCallback(async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {})
    setStoredToken(null)
    router.push('/login')
  }, [router])

  useEffect(() => {
    if (loading) return
    if (!me) router.replace('/login')
    else if (me.mustChangePassword && pathname !== '/app/account') router.replace('/app/account')
  }, [loading, me, router, pathname])

  if (loading || !me) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#080808]">
        <Loader2 className="h-7 w-7 animate-spin text-[#737373]" />
      </div>
    )
  }

  const visibleNav = NAV.map(section => ({
    ...section,
    items: section.items.filter(i => i.roles.includes('*') || (me.roles ?? [me.role]).some(r => i.roles.includes(r))),
  })).filter(s => s.items.length > 0)

  const isGalaxy = pathname.startsWith('/app/galaxy')

  // Inside ASTA's Galaxy: full-screen standalone Discord-like hub (no regular sidebar/header).
  if (isGalaxy) {
    return <div className="h-[100dvh] w-full overflow-hidden bg-[#080808]">{children}</div>
  }

  const initials = me.name.split(' ').map(w => w[0]).filter(Boolean).join('').slice(0, 2).toUpperCase() || 'A'

  return (
    <div className="min-h-screen bg-[#080808] text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-[#292929] bg-[#0A0A0A] sticky top-0 h-screen">
        <SidebarBrand />
        <ScrollArea className="flex-1 min-h-0">
          <NavLinks sections={visibleNav} pathname={pathname} />
        </ScrollArea>
        <SidebarFooterCard />
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-40 border-b border-[#292929] bg-[#080808]/95 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 lg:px-6">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden text-[#A3A3A3] hover:text-white hover:bg-[#202020]" aria-label="Open menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 bg-[#0A0A0A] border-r border-[#292929] text-white flex flex-col gap-0">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <SidebarBrand onNavigate={() => setMobileOpen(false)} />
                <ScrollArea className="flex-1 min-h-0">
                  <NavLinks sections={visibleNav} pathname={pathname} onNavigate={() => setMobileOpen(false)} />
                </ScrollArea>
                <SidebarFooterCard />
              </SheetContent>
            </Sheet>

            {/* Mobile brand mark */}
            <Link href="/app" className="flex items-center gap-2 lg:hidden shrink-0">
              <img src="/images/site/asta-logo-white.png" alt="ASTA" className="h-5 w-auto object-contain" />
              <span className="text-sm font-semibold text-white">AgencyOS</span>
            </Link>

            {/* Global Search */}
            <div className="relative flex-1 max-w-lg ml-auto lg:ml-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#737373] pointer-events-none" />
              <Input
                ref={searchInputRef}
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search clients, projects, deliverables…"
                className="pl-9 pr-14 h-9.5 rounded-lg border-[#292929] bg-[#111111] text-sm text-white placeholder:text-[#737373] focus-visible:border-[#525252] focus-visible:ring-white/10"
                aria-label="Global search"
              />
              <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-[#292929] bg-[#181818] px-1.5 py-0.5 text-[10px] font-medium text-[#737373] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                ⌘ K
              </kbd>
              {results.length > 0 && (
                <div className="absolute top-11 w-full rounded-xl border border-[#292929] bg-[#181818] shadow-2xl z-50 max-h-80 overflow-y-auto">
                  {results.map(r => (
                    <Link key={`${r.type}-${r.id}`} href={r.href} onClick={() => { setSearch(''); setResults([]) }}
                      className="block px-3.5 py-2.5 hover:bg-[#202020] border-b border-[#292929] last:border-0 transition-colors">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[#737373] mr-2">{r.type}</span>
                      <span className="text-sm font-medium text-white">{r.title}</span>
                      <span className="block text-xs text-[#A3A3A3] mt-0.5">{r.subtitle}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="ml-auto flex items-center gap-2">
              <CurrencyToggle className="hidden sm:flex" />

              <Button asChild variant="ghost" size="icon" className="relative text-[#A3A3A3] hover:text-white hover:bg-[#202020] rounded-lg">
                <Link href="/app/notifications" aria-label={`Notifications (${unread} unread)`}>
                  <Bell className="h-[18px] w-[18px]" />
                  {unread > 0 && (
                    <Badge className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 text-[9px] font-bold flex items-center justify-center rounded-full bg-rose-500 text-white border border-[#080808]">
                      {unread}
                    </Badge>
                  )}
                </Link>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="gap-2.5 pl-1.5 pr-2.5 h-9 rounded-full hover:bg-[#181818] text-white" aria-label="Account menu">
                    <span className="h-7 w-7 rounded-full bg-[#242424] border border-[#333333] text-white flex items-center justify-center text-[11px] font-semibold">
                      {initials}
                    </span>
                    <span className="hidden sm:inline text-sm font-medium text-white">{me.name}</span>
                    <ChevronDown className="hidden sm:inline h-3.5 w-3.5 text-[#737373]" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60 border-[#292929] bg-[#181818] text-white">
                  <DropdownMenuLabel className="py-2.5">
                    <div className="text-sm font-semibold text-white">{me.name}</div>
                    <div className="text-xs text-[#A3A3A3] truncate">{me.email}</div>
                    <Badge variant="outline" className="mt-1.5 text-[10px] border-[#292929] bg-[#111111] text-[#A3A3A3]">
                      {(me.roles ?? [me.role]).map(r => ROLE_LABELS[r] ?? r).slice(0, 2).join(' · ')}{(me.roles ?? [me.role]).length > 2 ? ` +${(me.roles ?? [me.role]).length - 2}` : ''}
                    </Badge>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-[#292929]" />
                  <DropdownMenuItem asChild className="focus:bg-[#202020] focus:text-white cursor-pointer">
                    <Link href="/app/account"><Settings className="h-4 w-4 mr-2 text-[#A3A3A3]" />Change password</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={logout} className="focus:bg-[#202020] focus:text-white cursor-pointer">
                    <LogOut className="h-4 w-4 mr-2 text-[#A3A3A3]" />Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="relative flex-1 min-w-0 overflow-x-clip">
          {/* Subtle ambient dark wave backdrop echoing the approved AgencyOS mockup */}
          <div className="pointer-events-none fixed inset-x-0 top-16 h-[420px] overflow-hidden opacity-45 lg:left-64 z-0" aria-hidden="true">
            <svg className="h-full w-full" viewBox="0 0 1200 420" fill="none" preserveAspectRatio="none">
              <defs>
                <linearGradient id="asta-shell-wave" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0)" />
                  <stop offset="50%" stopColor="rgba(255,255,255,0.08)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0)" />
                </linearGradient>
              </defs>
              <path d="M-40 240 C 260 60, 620 340, 1260 120 L 1260 440 L -40 440 Z" fill="url(#asta-shell-wave)" opacity="0.35" />
              <path d="M-40 240 C 260 60, 620 340, 1260 120" stroke="rgba(255,255,255,0.1)" strokeWidth="1" fill="none" />
            </svg>
          </div>
          <div className="relative z-10 mx-auto max-w-7xl px-4 py-6 lg:px-8">{children}</div>
        </main>

        <footer className="relative z-10 border-t border-[#1c1c1c] py-3.5 px-6 text-center text-xs text-[#737373]">
          AgencyOS — unified website &amp; video production operations
        </footer>
      </div>
    </div>
  )
}
