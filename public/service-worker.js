// Offline reel mais volontairement limite a l'app shell + assets statiques
// (JS/CSS/images hashes -> caching agressif sans risque de contenu perime).
// Les server functions TanStack Start (donnees de session/tier list, POST
// de mutation) ne sont jamais interceptees : les cacher demanderait une
// strategie d'invalidation/sync par utilisateur, une decision d'architecture
// a part entiere, pas une "finition" -> hors scope ici (ponytail: si besoin
// un jour, commencer par les seules routes GET idempotentes en
// stale-while-revalidate).
const VERSION = 'v2'
const SHELL_CACHE = `tierwatch-shell-${VERSION}`
const RUNTIME_CACHE = `tierwatch-runtime-${VERSION}`
const SHELL_ASSETS = ['/', '/manifest.webmanifest', '/icons/icon.svg']

const STATIC_ASSET_RE = /\.(?:js|css|png|jpg|jpeg|svg|webp|woff2?|ico)$/

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)))
})

self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL_CACHE, RUNTIME_CACHE])
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

// Un client demande explicitement de sauter l'attente (bouton "recharger"
// affiche par __root.tsx quand une mise a jour est detectee).
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Cloner tout de suite, avant que quoi que ce soit d'autre ne
          // commence a lire le corps de la reponse (une seule lecture
          // possible sans clone prealable -> sinon "Response body is
          // already used" des que le navigateur consomme la reponse
          // renvoyee par respondWith en parallele de notre propre lecture).
          const toCache = response.clone()
          event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.put(request, toCache)))
          return response
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/'))),
    )
    return
  }

  if (STATIC_ASSET_RE.test(new URL(request.url).pathname)) {
    // Cache-first : assets hashes par Vite, immuables -> pas besoin de
    // revalider une fois presents.
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const toCache = response.clone()
            event.waitUntil(caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, toCache)))
            return response
          }),
      ),
    )
  }
})
