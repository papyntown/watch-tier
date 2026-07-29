import { createFileRoute, redirect } from '@tanstack/react-router'

// Comme _authenticated, mais laisse passer les invites (isGuest) en plus
// des comptes connectes : context.auth.isAuthenticated est vrai des qu'un
// utilisateur (invite ou non) est present en session.
export const Route = createFileRoute('/_member')({
  beforeLoad: ({ context }) => {
    if (!context.auth.isAuthenticated) {
      throw redirect({ to: '/login' })
    }
  },
})
