import { Link } from '@tanstack/react-router'
import ThemeToggle from './ThemeToggle'

interface HeaderProps {
  auth: {
    isAuthenticated: boolean
    user: { email: string | null; name: string | null; isGuest: boolean } | null
  }
}

export default function Header({ auth }: HeaderProps) {
  return (
    <header className="sticky top-0 z-50 border-b border-[var(--line)] bg-[var(--header-bg)] px-4 backdrop-blur-lg">
      <nav className="page-wrap flex flex-wrap items-center gap-x-3 gap-y-2 py-3 sm:py-4">
        <h2 className="m-0 flex-shrink-0 text-base font-semibold tracking-tight">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--chip-line)] bg-[var(--chip-bg)] px-3 py-1.5 text-sm text-[var(--sea-ink)] no-underline shadow-[0_8px_24px_rgba(30,90,72,0.08)] sm:px-4 sm:py-2"
          >
            <span className="h-2 w-2 rounded-full bg-[linear-gradient(90deg,#56c6be,#7ed3bf)]" />
            TierWatch
          </Link>
        </h2>

        <div className="order-3 flex w-full flex-wrap items-center gap-x-4 gap-y-1 pb-1 text-sm font-semibold sm:order-none sm:w-auto sm:flex-nowrap sm:pb-0">
          <Link
            to="/"
            className="nav-link"
            activeProps={{ className: 'nav-link is-active' }}
            activeOptions={{ exact: true }}
          >
            Accueil
          </Link>
          {auth.user && !auth.user.isGuest ? (
            <>
              <Link
                to="/sessions"
                className="nav-link"
                activeProps={{ className: 'nav-link is-active' }}
              >
                Sessions
              </Link>
              <Link
                to="/animes"
                className="nav-link"
                activeProps={{ className: 'nav-link is-active' }}
              >
                Animes
              </Link>
              <Link
                to="/account"
                className="nav-link"
                activeProps={{ className: 'nav-link is-active' }}
              >
                Compte
              </Link>
            </>
          ) : auth.user?.isGuest ? (
            <span className="nav-link">Invite : {auth.user.name}</span>
          ) : (
            <Link
              to="/login"
              className="nav-link"
              activeProps={{ className: 'nav-link is-active' }}
            >
              Connexion
            </Link>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
        </div>
      </nav>
    </header>
  )
}
