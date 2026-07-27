import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { listImportedSeries } from '../../../server/anilist/functions'
import { createSession, joinSessionByCode, listMySessions } from '../../../server/sessions/functions'

export const Route = createFileRoute('/_authenticated/sessions/')({
  loader: async () => {
    const [mySessions, importedSeries] = await Promise.all([
      listMySessions(),
      listImportedSeries(),
    ])
    return { mySessions, importedSeries }
  },
  component: SessionsPage,
})

function SessionsPage() {
  const { mySessions, importedSeries } = Route.useLoaderData()
  const router = useRouter()

  const [seriesId, setSeriesId] = useState(importedSeries[0]?.id.toString() ?? '')
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState('')

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    setCreateError('')
    try {
      const created = await createSession({ data: { seriesId: Number(seriesId), name } })
      await router.invalidate()
      router.navigate({ to: '/sessions/$sessionId', params: { sessionId: String(created.id) } })
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Erreur de creation.')
    } finally {
      setCreating(false)
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    setJoining(true)
    setJoinError('')
    try {
      const session = await joinSessionByCode({ data: { inviteCode: code } })
      await router.invalidate()
      router.navigate({ to: '/sessions/$sessionId', params: { sessionId: String(session.id) } })
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Erreur.')
    } finally {
      setJoining(false)
    }
  }

  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <section className="island-shell demo-panel mb-6">
        <p className="island-kicker mb-2">Mes sessions</p>
        {mySessions.length === 0 ? (
          <p className="demo-muted">Aucune session pour l'instant.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {mySessions.map((s) => (
              <li key={s.id} className="demo-list-item flex items-center gap-3">
                {s.seriesPoster && (
                  <img src={s.seriesPoster} alt="" className="h-14 w-10 rounded object-cover" />
                )}
                <div className="flex-1">
                  <Link
                    to="/sessions/$sessionId"
                    params={{ sessionId: String(s.id) }}
                    className="font-semibold no-underline"
                  >
                    {s.name}
                  </Link>
                  <p className="demo-muted text-xs">{s.seriesTitle}</p>
                </div>
                <span className="demo-pill">{s.role === 'creator' ? 'Createur' : 'Membre'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="island-shell demo-panel mb-6">
        <p className="island-kicker mb-2">Creer une session</p>
        {importedSeries.length === 0 ? (
          <p className="demo-muted">
            Importe d'abord un anime depuis <Link to="/animes">la page Animes</Link>.
          </p>
        ) : (
          <form onSubmit={handleCreate} className="flex flex-col gap-3">
            <select
              value={seriesId}
              onChange={(e) => setSeriesId(e.target.value)}
              className="demo-select"
            >
              {importedSeries.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom de la session (ex: Soiree entre amis)"
              className="demo-input"
            />
            <button type="submit" disabled={creating} className="demo-button">
              {creating ? 'Creation...' : 'Creer la session'}
            </button>
            {createError && <p className="demo-alert demo-alert-danger">{createError}</p>}
          </form>
        )}
      </section>

      <section className="island-shell demo-panel">
        <p className="island-kicker mb-2">Rejoindre une session</p>
        <form onSubmit={handleJoin} className="flex gap-2">
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code d'invitation"
            className="demo-input"
          />
          <button type="submit" disabled={joining} className="demo-button demo-input-fit">
            {joining ? 'Connexion...' : 'Rejoindre'}
          </button>
        </form>
        {joinError && <p className="demo-alert demo-alert-danger mt-3">{joinError}</p>}
      </section>
    </main>
  )
}
