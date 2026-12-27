import { ChangePasswordForm } from './change-password-form'
import { LoginBackground } from '@/components/auth/login-background'
import { DarkThemeSync } from '@/components/auth/dark-theme-sync'

export default function ChangePasswordPage() {
  return (
    <main className="asta-dark dark relative flex min-h-screen flex-1 items-center justify-center overflow-hidden bg-[#080808] px-4 py-12 lg:py-16 text-white">
      <DarkThemeSync />
      <LoginBackground />
      <div className="relative z-10 w-full max-w-md">
        <ChangePasswordForm />
      </div>
    </main>
  )
}
