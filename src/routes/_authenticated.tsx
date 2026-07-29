import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: ({ context }) => {
    // isGuest exclu ici (contrairement a _member) : creer une session,
    // importer un anime ou voir /account exige un vrai compte.
    if (!context.auth.isAuthenticated || context.auth.user?.isGuest) {
      throw redirect({ to: '/login' })
    }
  },
})
