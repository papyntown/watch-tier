import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { addManualCharacter, getSessionCharacters, updateCharacterEpisode } from '../../../../server/sessions/functions'

export const Route = createFileRoute('/_authenticated/sessions/$sessionId/admin')({
  loader: ({ params }) => getSessionCharacters({ data: { sessionId: Number(params.sessionId) } }),
  component: SessionAdminPage,
})

function SessionAdminPage() {
  const { session, characters } = Route.useLoaderData()
  const router = useRouter()

  const [savingId, setSavingId] = useState<number | null>(null)
  const [error, setError] = useState('')

  const [name, setName] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [episode, setEpisode] = useState('1')
  const [adding, setAdding] = useState(false)

  async function handleEpisodeChange(characterId: number, value: string) {
    const parsed = Number(value)
    if (!Number.isInteger(parsed) || parsed < 1) return

    setSavingId(characterId)
    setError('')
    try {
      await updateCharacterEpisode({
        data: { sessionId: session.id, characterId, firstAppearanceEpisode: parsed },
      })
      await router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.')
    } finally {
      setSavingId(null)
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setAdding(true)
    setError('')
    try {
      await addManualCharacter({
        data: {
          sessionId: session.id,
          name,
          imageUrl: imageUrl || undefined,
          firstAppearanceEpisode: Number(episode),
        },
      })
      setName('')
      setImageUrl('')
      setEpisode('1')
      await router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur d'ajout.")
    } finally {
      setAdding(false)
    }
  }

  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <section className="island-shell demo-panel mb-6">
        <p className="island-kicker mb-2">Administration</p>
        <h1 className="demo-title mb-4 text-2xl">{session.name}</h1>
        <p className="demo-muted text-sm">
          Episode d'apparition de chaque personnage pour cette session. Un
          personnage est debloque a l'episode N si son episode d'apparition
          est &lt;= N.
        </p>
      </section>

      {error && <p className="demo-alert demo-alert-danger mb-4">{error}</p>}

      <section className="island-shell demo-panel mb-6">
        <ul className="flex flex-col gap-2">
          {characters.map((c) => (
            <li key={c.characterId} className="demo-list-item flex items-center gap-3">
              {c.imageUrl && (
                <img src={c.imageUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
              )}
              <div className="flex-1">
                <p className="font-semibold">{c.name}</p>
                <p className="demo-muted text-xs">
                  {c.addedManually ? 'Ajoute manuellement' : c.role}
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                Episode
                <input
                  type="number"
                  min={1}
                  defaultValue={c.firstAppearanceEpisode}
                  onBlur={(e) => handleEpisodeChange(c.characterId, e.target.value)}
                  disabled={savingId === c.characterId}
                  className="demo-input demo-input-fit w-20"
                />
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="island-shell demo-panel">
        <p className="island-kicker mb-2">Ajouter un personnage manquant</p>
        <form onSubmit={handleAdd} className="flex flex-col gap-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nom du personnage"
            className="demo-input"
          />
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="URL de l'image (optionnel)"
            className="demo-input"
          />
          <label className="flex items-center gap-2 text-sm">
            Episode d'apparition
            <input
              type="number"
              min={1}
              required
              value={episode}
              onChange={(e) => setEpisode(e.target.value)}
              className="demo-input demo-input-fit w-20"
            />
          </label>
          <button type="submit" disabled={adding} className="demo-button">
            {adding ? 'Ajout...' : 'Ajouter'}
          </button>
        </form>
      </section>
    </main>
  )
}
