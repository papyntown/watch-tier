import { createFileRoute, useRouter } from '@tanstack/react-router'
import { logout } from '../../server/auth/functions'

export const Route = createFileRoute('/_authenticated/account')({
  component: AccountPage,
})

function AccountPage() {
  const { auth } = Route.useRouteContext()
  const router = useRouter()

  async function handleLogout() {
    await logout()
    await router.invalidate()
    router.navigate({ to: '/login' })
  }

  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <div className="island-shell demo-panel max-w-md">
        <p className="island-kicker mb-2">Mon compte</p>
        <p className="mb-4 text-sm text-[var(--sea-ink-soft)]">
          Connecte en tant que <strong>{auth.user?.email}</strong>
        </p>
        <button onClick={handleLogout} className="demo-button demo-button-secondary">
          Se deconnecter
        </button>
      </div>
    </main>
  )
}
