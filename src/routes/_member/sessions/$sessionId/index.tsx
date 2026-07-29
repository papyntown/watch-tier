import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { getSessionDetail } from '../../../../server/sessions/functions'
import { listMyTierListStatuses } from '../../../../server/tierlists/functions'

export const Route = createFileRoute('/_member/sessions/$sessionId/')({
  loader: async ({ params }) => {
    const sessionId = Number(params.sessionId)
    const [detail, myEpisodes] = await Promise.all([
      getSessionDetail({ data: { sessionId } }),
      listMyTierListStatuses({ data: { sessionId } }),
    ])
    return { ...detail, myEpisodes }
  },
  component: SessionDetailPage,
})

function SessionDetailPage() {
  const { session, series, members, myEpisodes } = Route.useLoaderData()
  const { auth } = Route.useRouteContext()
  const [copied, setCopied] = useState(false)
  const nextEpisode = (myEpisodes.at(-1)?.episodeNumber ?? 0) + 1
  const [episode, setEpisode] = useState(String(nextEpisode))
  const myRole = members.find((m) => m.userId === auth.user?.id)?.role

  async function handleCopy() {
    const link = `${window.location.origin}/join/${session.inviteCode}`
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <section className="island-shell demo-panel mb-6">
        <p className="island-kicker mb-2">{series?.title}</p>
        <h1 className="demo-title mb-4 text-2xl">{session.name}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <code className="demo-code-block">{session.inviteCode}</code>
          <button onClick={handleCopy} className="demo-button demo-button-secondary">
            {copied ? 'Copie !' : "Copier le lien d'invitation"}
          </button>
          {myRole === 'creator' && (
            <Link
              to="/sessions/$sessionId/admin"
              params={{ sessionId: String(session.id) }}
              className="demo-button demo-button-secondary"
            >
              Gerer les personnages
            </Link>
          )}
        </div>
      </section>

      <section className="island-shell demo-panel mb-6">
        <p className="island-kicker mb-2">Ma tier list</p>
        <form
          onSubmit={(e) => e.preventDefault()}
          className="flex items-center gap-2"
        >
          <label className="flex items-center gap-2 text-sm">
            Episode
            <input
              type="number"
              min={1}
              value={episode}
              onChange={(e) => setEpisode(e.target.value)}
              className="demo-input demo-input-fit w-20"
            />
          </label>
          <Link
            to="/sessions/$sessionId/episode/$episodeNumber"
            params={{ sessionId: String(session.id), episodeNumber: episode || '1' }}
            className="demo-button"
          >
            Ouvrir
          </Link>
        </form>

        {myEpisodes.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {myEpisodes.map((e) => (
              <li key={e.episodeNumber}>
                <Link
                  to="/sessions/$sessionId/episode/$episodeNumber"
                  params={{ sessionId: String(session.id), episodeNumber: String(e.episodeNumber) }}
                  className="demo-pill no-underline"
                >
                  Ep. {e.episodeNumber} · {e.status === 'validated' ? 'Validee' : 'En cours'}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="island-shell demo-panel">
        <p className="island-kicker mb-2">Membres</p>
        <ul className="flex flex-col gap-2">
          {members.map((m) => (
            <li key={m.userId} className="demo-list-item flex items-center justify-between">
              <span>{m.name ?? m.email}</span>
              <span className="demo-pill">{m.role === 'creator' ? 'Createur' : 'Membre'}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
