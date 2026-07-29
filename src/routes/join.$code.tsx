import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { joinSessionAsGuest, joinSessionByCode } from '../server/sessions/functions'

// Route hors _authenticated/_member : accessible sans aucune session (c'est
// justement le point d'entree des invites). Si un utilisateur (connecte ou
// deja invite) est present, on rejoint direct et on redirige, comme avant.
// Sinon on affiche un choix : se connecter, ou continuer en invite (pseudo).
export const Route = createFileRoute('/join/$code')({
  beforeLoad: async ({ params, context }) => {
    if (!context.auth.isAuthenticated) return
    const session = await joinSessionByCode({ data: { inviteCode: params.code } })
    throw redirect({ to: '/sessions/$sessionId', params: { sessionId: String(session.id) } })
  },
  component: JoinPage,
})

function JoinPage() {
  const { code } = Route.useParams()
  const router = useRouter()
  const [name, setName] = useState('')
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')

  async function handleGuestJoin(e: React.FormEvent) {
    e.preventDefault()
    setJoining(true)
    setError('')
    try {
      const session = await joinSessionAsGuest({ data: { inviteCode: code, name } })
      await router.invalidate()
      router.navigate({ to: '/sessions/$sessionId', params: { sessionId: String(session.id) } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.')
    } finally {
      setJoining(false)
    }
  }

  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <div className="demo-center">
        <div className="demo-panel island-shell w-full max-w-sm">
          <p className="island-kicker mb-2">Invitation</p>
          <h1 className="demo-title mb-4 text-2xl">Rejoindre la session</h1>

          <form onSubmit={handleGuestJoin} className="flex flex-col gap-3">
            <input
              type="text"
              required
              maxLength={50}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ton pseudo"
              className="demo-input"
            />
            <button type="submit" disabled={joining} className="demo-button">
              {joining ? 'Connexion...' : 'Rejoindre en tant qu\'invite'}
            </button>
            {error && <p className="demo-alert demo-alert-danger">{error}</p>}
          </form>

          <p className="demo-muted my-3 text-center text-xs">ou</p>

          <a href="/login" className="demo-button demo-button-secondary inline-flex w-full justify-center">
            Se connecter (compte existant)
          </a>
          <p className="demo-muted mt-2 text-xs">
            Une fois connecte, reclique sur le lien d'invitation pour rejoindre.
          </p>
        </div>
      </div>
    </main>
  )
}
