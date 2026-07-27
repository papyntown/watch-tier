import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { getSessionDetail } from '../../../../server/sessions/functions'

export const Route = createFileRoute('/_authenticated/sessions/$sessionId/')({
  loader: ({ params }) => getSessionDetail({ data: { sessionId: Number(params.sessionId) } }),
  component: SessionDetailPage,
})

function SessionDetailPage() {
  const { session, series, members } = Route.useLoaderData()
  const { auth } = Route.useRouteContext()
  const [copied, setCopied] = useState(false)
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
