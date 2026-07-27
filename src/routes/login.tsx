import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { requestMagicLink } from '../server/auth/functions'

export const Route = createFileRoute('/login')({
  validateSearch: z.object({
    error: z.string().optional(),
  }),
  component: LoginPage,
})

function LoginPage() {
  const search = Route.useSearch()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus('sending')
    setError('')
    try {
      await requestMagicLink({ data: { email } })
      setStatus('sent')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.')
    }
  }

  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <div className="demo-center">
        <div className="demo-panel island-shell w-full max-w-sm">
          <p className="island-kicker mb-2">Connexion</p>
          <h1 className="demo-title mb-4 text-2xl">Recevoir un lien magique</h1>

          {search.error && (
            <p className="demo-alert demo-alert-danger mb-4">
              Ce lien est invalide ou a expire. Redemande-en un.
            </p>
          )}

          {status === 'sent' ? (
            <p className="demo-muted">
              Verifie ta boite mail (ou la console du serveur en dev) : un
              lien de connexion valable 15 minutes vient d'etre envoye a{' '}
              <strong>{email}</strong>.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="toi@exemple.com"
                className="demo-input"
              />
              <button type="submit" disabled={status === 'sending'} className="demo-button">
                {status === 'sending' ? 'Envoi...' : 'Recevoir le lien'}
              </button>
              {status === 'error' && <p className="demo-alert demo-alert-danger">{error}</p>}
            </form>
          )}
        </div>
      </div>
    </main>
  )
}
