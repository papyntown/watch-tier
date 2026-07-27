import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import Footer from '../components/Footer'
import Header from '../components/Header'
import { getCurrentUser } from '../server/auth/functions'

import appCss from '../styles.css?url'

const THEME_INIT_SCRIPT = `(function(){try{var stored=window.localStorage.getItem('theme');var mode=(stored==='light'||stored==='dark'||stored==='auto')?stored:'auto';var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;var resolved=mode==='auto'?(prefersDark?'dark':'light'):mode;var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(resolved);if(mode==='auto'){root.removeAttribute('data-theme')}else{root.setAttribute('data-theme',mode)}root.style.colorScheme=resolved;}catch(e){}})();`

// Un service worker ne doit jamais tourner en dev : Vite ne "hash" pas les
// URLs de modules, donc un "/" mis en cache devient vite un HTML perime
// hydrate contre un bundle JS a jour -> mismatch d'hydratation. En dev, ce
// script desinstalle plutot tout SW deja enregistre et vide son cache.
const SW_REGISTER_SCRIPT = `(function(){if(!('serviceWorker' in navigator))return;if(${import.meta.env.PROD}){window.addEventListener('load',function(){navigator.serviceWorker.register('/service-worker.js').catch(function(){});});}else{navigator.serviceWorker.getRegistrations().then(function(regs){regs.forEach(function(r){r.unregister();});});if(window.caches){caches.keys().then(function(keys){keys.forEach(function(k){caches.delete(k);});});}}})();`

export const Route = createRootRoute({
  beforeLoad: async () => {
    const user = await getCurrentUser()
    return { auth: { isAuthenticated: user != null, user } }
  },
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      {
        title: 'TierWatch',
      },
      {
        name: 'description',
        content:
          "Classe les personnages d'un anime en tier list, episode par episode, et compare avec tes amis.",
      },
      {
        name: 'theme-color',
        content: '#328f97',
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: appCss,
      },
      {
        rel: 'manifest',
        href: '/manifest.webmanifest',
      },
      {
        rel: 'icon',
        href: '/icons/icon.svg',
        type: 'image/svg+xml',
      },
      {
        rel: 'apple-touch-icon',
        href: '/icons/icon.svg',
      },
    ],
  }),
  notFoundComponent: NotFound,
  shellComponent: RootDocument,
})

function NotFound() {
  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <div className="demo-center">
        <div className="demo-panel island-shell text-center">
          <p className="island-kicker mb-2">404</p>
          <h1 className="demo-title mb-3 text-2xl">Page introuvable</h1>
          <p className="demo-muted mb-4">Cette page n'existe pas (ou plus).</p>
          <a href="/" className="demo-button inline-flex">
            Retour a l'accueil
          </a>
        </div>
      </div>
    </main>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  const { auth } = Route.useRouteContext()

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SW_REGISTER_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="font-sans antialiased [overflow-wrap:anywhere] selection:bg-[rgba(79,184,178,0.24)]">
        <Header auth={auth} />
        {children}
        <Footer />
        <TanStackDevtools
          config={{
            position: 'bottom-right',
          }}
          plugins={[
            {
              name: 'Tanstack Router',
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
        <Scripts />
      </body>
    </html>
  )
}
