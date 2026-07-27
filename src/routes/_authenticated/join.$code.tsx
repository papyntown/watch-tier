import { createFileRoute, redirect } from '@tanstack/react-router'
import { joinSessionByCode } from '../../server/sessions/functions'

// Rejoint automatiquement la session via le lien d'invitation puis
// redirige. Comme /auth/verify, si l'utilisateur n'est pas connecte, le
// garde _authenticated redirige vers /login et le lien devra etre reclique
// une fois connecte (meme limite acceptee qu'a l'Etape 2).
export const Route = createFileRoute('/_authenticated/join/$code')({
  beforeLoad: async ({ params }) => {
    const session = await joinSessionByCode({ data: { inviteCode: params.code } })
    throw redirect({ to: '/sessions/$sessionId', params: { sessionId: String(session.id) } })
  },
})
