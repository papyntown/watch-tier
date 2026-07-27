import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import type { AniListSearchResult } from '../../server/anilist/search'
import { importAnilistAnime, listImportedSeries, searchAnilistAnime } from '../../server/anilist/functions'

export const Route = createFileRoute('/_authenticated/animes')({
  loader: () => listImportedSeries(),
  component: AnimesPage,
})

function AnimesPage() {
  const importedSeries = Route.useLoaderData()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Array<AniListSearchResult> | null>(null)
  const [searching, setSearching] = useState(false)
  const [importingId, setImportingId] = useState<number | null>(null)
  const [error, setError] = useState('')

  const importedAnilistIds = new Set(importedSeries.map((s) => s.anilistId))

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    setSearching(true)
    setError('')
    try {
      const data = await searchAnilistAnime({ data: { query } })
      setResults(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de recherche.')
    } finally {
      setSearching(false)
    }
  }

  async function handleImport(anilistId: number) {
    setImportingId(anilistId)
    setError('')
    try {
      await importAnilistAnime({ data: { anilistId } })
      await router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur d'import.")
    } finally {
      setImportingId(null)
    }
  }

  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <section className="island-shell demo-panel mb-6">
        <p className="island-kicker mb-2">Animes</p>
        <h1 className="demo-title mb-4 text-2xl">Importer un anime depuis AniList</h1>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            required
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Titre de l'anime..."
            className="demo-input"
          />
          <button type="submit" disabled={searching} className="demo-button demo-input-fit">
            {searching ? 'Recherche...' : 'Rechercher'}
          </button>
        </form>

        {error && <p className="demo-alert demo-alert-danger mt-3">{error}</p>}

        {results && (
          <ul className="mt-4 flex flex-col gap-2">
            {results.length === 0 && <p className="demo-muted">Aucun resultat.</p>}
            {results.map((r) => {
              const title = r.title.english ?? r.title.romaji ?? 'Sans titre'
              const alreadyImported = importedAnilistIds.has(r.id)
              return (
                <li key={r.id} className="demo-list-item flex items-center gap-3">
                  {r.coverImage.large && (
                    <img
                      src={r.coverImage.large}
                      alt=""
                      className="h-16 w-11 rounded object-cover"
                    />
                  )}
                  <div className="flex-1">
                    <p className="font-semibold">{title}</p>
                    <p className="demo-muted text-xs">
                      {r.episodes ? `${r.episodes} episodes` : 'Episodes inconnus'}
                      {r.format ? ` - ${r.format}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={alreadyImported || importingId === r.id}
                    onClick={() => handleImport(r.id)}
                    className="demo-button demo-button-secondary"
                  >
                    {alreadyImported
                      ? 'Deja importe'
                      : importingId === r.id
                        ? 'Import...'
                        : 'Importer'}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="island-shell demo-panel">
        <p className="island-kicker mb-2">Deja importes</p>
        {importedSeries.length === 0 ? (
          <p className="demo-muted">Aucun anime importe pour l'instant.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {importedSeries.map((s) => (
              <li key={s.id} className="demo-list-item flex items-center gap-3">
                {s.posterUrl && (
                  <img src={s.posterUrl} alt="" className="h-16 w-11 rounded object-cover" />
                )}
                <div>
                  <p className="font-semibold">{s.title}</p>
                  <p className="demo-muted text-xs">
                    {s.episodeCount ? `${s.episodeCount} episodes` : 'Episodes inconnus'}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
