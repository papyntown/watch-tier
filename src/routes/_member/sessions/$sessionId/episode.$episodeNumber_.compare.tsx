import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { getEpisodeComparison } from '../../../../server/tierlists/functions'

export const Route = createFileRoute('/_member/sessions/$sessionId/episode/$episodeNumber_/compare')({
  loader: ({ params }) =>
    getEpisodeComparison({
      data: { sessionId: Number(params.sessionId), episodeNumber: Number(params.episodeNumber) },
    }),
  component: ComparisonPage,
})

function ComparisonPage() {
  const { members, characters, stats } = Route.useLoaderData()
  const { sessionId, episodeNumber } = Route.useParams()
  const [view, setView] = useState<'columns' | 'table'>('columns')

  const charactersById = Object.fromEntries(characters.map((c) => [c.id, c]))

  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <section className="island-shell demo-panel mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="island-kicker mb-2">Comparaison</p>
            <h1 className="demo-title text-2xl">Episode {episodeNumber}</h1>
          </div>
          <Link
            to="/sessions/$sessionId/episode/$episodeNumber"
            params={{ sessionId, episodeNumber }}
            className="demo-button demo-button-secondary"
          >
            Retour a l'editeur
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <p>
            <span className="demo-muted">Le plus clivant : </span>
            {stats.mostDivisive ? `${stats.mostDivisive.name} (ecart ${stats.mostDivisive.spread})` : 'Pas assez de donnees'}
          </p>
          <p>
            <span className="demo-muted">Le plus consensuel : </span>
            {stats.mostConsensual ? `${stats.mostConsensual.name} (ecart ${stats.mostConsensual.spread})` : 'Pas assez de donnees'}
          </p>
          <p>
            <span className="demo-muted">Ecart de rang moyen : </span>
            {stats.averageSpread !== null ? stats.averageSpread.toFixed(1) : '-'}
          </p>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            onClick={() => setView('columns')}
            className={`demo-button ${view === 'columns' ? '' : 'demo-button-secondary'}`}
          >
            Cote a cote
          </button>
          <button
            onClick={() => setView('table')}
            className={`demo-button ${view === 'table' ? '' : 'demo-button-secondary'}`}
          >
            Tableau
          </button>
        </div>
      </section>

      {view === 'columns' ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {members.map((m) => (
            <section key={m.userId} className="island-shell demo-panel w-64 flex-shrink-0">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="font-semibold">{m.name ?? m.email}</p>
                <span className="demo-pill">
                  {m.status === 'validated' ? 'Validee' : m.status === 'in_progress' ? 'En cours' : 'Pas commence'}
                </span>
              </div>
              {m.tiers.length === 0 ? (
                <p className="demo-muted text-xs">Aucune tier list pour cet episode.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {m.tiers.map((t) => (
                    <div key={t.id} className="rounded border border-[var(--line)] p-2">
                      <p className="mb-1 text-xs font-semibold" style={{ color: t.color }}>
                        {t.name}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {t.characterIds.length === 0 && <span className="demo-muted text-xs">—</span>}
                        {t.characterIds.map((cid) => (
                          <span key={cid} className="demo-pill text-xs">
                            {charactersById[cid]?.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="demo-table-shell overflow-x-auto">
          <table className="demo-table">
            <thead>
              <tr>
                <th>Personnage</th>
                {members.map((m) => (
                  <th key={m.userId}>{m.name ?? m.email}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {characters.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  {members.map((m) => {
                    const tier = m.tiers.find((t) => t.characterIds.includes(c.id))
                    return (
                      <td key={m.userId} style={tier ? { color: tier.color } : undefined}>
                        {tier ? tier.name : '—'}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}
