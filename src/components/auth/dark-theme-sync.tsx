'use client'

import { useEffect } from 'react'

/**
 * Syncs `dark` and `asta-dark` onto <html> while mounted inside /app or /login,
 * so Radix portals (Dialog, Select, Popover, DropdownMenu, Toast) inherit the
 * monochrome dark tokens without affecting public `.site-scope` routes.
 */
export function DarkThemeSync() {
  useEffect(() => {
    const html = document.documentElement
    html.classList.add('dark', 'asta-dark')
    return () => {
      html.classList.remove('dark', 'asta-dark')
    }
  }, [])

  return null
}
