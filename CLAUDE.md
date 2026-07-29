# CLAUDE.md

## Projet
TierWatch — PWA mobile-first. Un groupe d'amis cree une session liee a un
anime et, episode par episode, chaque membre classe en asynchrone les
personnages debloques (apparus jusqu'a l'episode courant) dans une tier list
personnelle façon TierMaker. On peut ensuite comparer les tier lists des
membres pour un meme episode.

## Stack
- TanStack Start (React 19 + TanStack Router, file-based routing, server functions)
- PostgreSQL + Drizzle ORM
- Tailwind CSS v4 (config CSS via `@theme`, pas de `tailwind.config.js`), mobile-first, PWA installable
- AniList GraphQL API (https://graphql.anilist.co) pour amorcer series/episodes/personnages
- Zustand pour l'etat client de l'editeur de tier list
- dnd-kit pour le drag-and-drop (a confirmer a l'Etape 6)
- pnpm comme gestionnaire de paquets

## Auth
Lien magique (magic link par email). Pas de mot de passe a stocker.
Detail d'implementation a trancher a l'Etape 2 (table `users`, tokens a
usage unique + expiration, envoi d'email).

## Entites principales
User, Session (anime + membres + createur/admin), Membership, Series, Episode,
Character (`firstAppearanceEpisode` editable manuellement), Tier
(rang nomme/colore/ordonne), TierList (unique par user+session+episode),
Placement (character -> tier).

Regle metier centrale : un personnage est "debloque" a l'episode N si
`firstAppearanceEpisode <= N`. AniList ne fournit pas cette info : elle est
amorcee a 1 par defaut a l'import puis corrigee manuellement par le createur
de la session (metadonnees propres a la session, pas globales, pour eviter
les conflits entre sessions sur le meme anime).

## Architecture / conventions
- Routing : `src/routes` (file-based, TanStack Router). Un groupe de routes
  par session (`sessions/$sessionId/...`).
- Logique metier et acces DB : uniquement dans `src/server/**`, jamais
  directement dans les composants. Les routes/composants appellent des
  server functions.
- Acces DB : uniquement via Drizzle (`src/db/client.ts`), pas de SQL brut
  sauf cas justifie.
- Client AniList : centralise dans `src/server/anilist`, jamais appele
  depuis le client.
- Etat client ephemere de l'editeur de tier list : Zustand (`src/stores`).
  Le reste de l'etat vient du serveur (loaders TanStack Router / server
  functions), pas de duplication inutile cote client.
- Style : Tailwind, mobile-first (base = mobile, breakpoints en plus).
- Avant toute modification touchant routing/server functions/SSR/devtools,
  verifier les skills TanStack Intent listes dans AGENTS.md.

## PWA
- Manifest : `public/manifest.webmanifest` (nom, icones, theme/background color).
- Icone : `public/icons/icon.svg` (placeholder simple, un seul fichier pour
  les purposes `any` et `maskable`). Set d'icones PNG multi-tailles a faire
  a l'Etape 9 si besoin (compatibilite iOS plus stricte que Chrome/Android).
- Service worker : `public/service-worker.js`, cache minimal de l'app shell
  pour rendre l'app installable. Ce n'est PAS une vraie strategie offline
  (pas de cache API/donnees, pas de gestion de mise a jour) — a construire
  a l'Etape 9.
- Enregistrement du SW + lien manifest : `src/routes/__root.tsx`. Le SW ne
  s'enregistre **qu'en production** (`import.meta.env.PROD`) — en dev, Vite
  ne "hash" pas les URLs de modules, donc un `/` mis en cache par le SW sert
  vite un HTML perime hydrate contre un bundle JS a jour, ce qui provoque
  des erreurs d'hydratation React. En dev, ce meme script desinstalle tout
  SW deja present + vide son cache pour s'auto-corriger.
  Si un SW etait deja installe AVANT ce correctif, son cache peut continuer
  a servir l'ancien HTML (avec l'ancien script qui ne se desinstalle pas
  tout seul) indefiniment. Fix manuel unique : DevTools -> Application ->
  Service Workers -> Unregister, puis recharger.

## Base de donnees
- Postgres hebergee sur Neon (dev). Connexion via driver standard `pg` +
  `drizzle-orm/node-postgres` (pas de package Neon-specifique, reste
  portable si on change d'hebergeur).
- `DATABASE_URL` dans `.env` (jamais commite ; voir `.env.example` pour le
  format). `.env` deja dans `.gitignore`.
- Schema : `src/db/schema.ts` (10 tables + `relations()` Drizzle pour les
  requetes avec `db.query.*.findMany({ with: ... })`).
  - `characters` est partage entre sessions portant sur la meme serie.
    `session_characters` porte la surcharge propre a chaque session
    (`firstAppearanceEpisode`, `addedManually`) — decision de l'Etape 0
    pour eviter la duplication nom/image entre sessions du meme anime.
  - `sessions` = l'entite metier "session de visionnage", a ne pas
    confondre avec une session d'authentification (Etape 2).
- Migrations : `src/db/migrations/` (generees par drizzle-kit, jamais
  editees a la main).
- Seed : `src/db/seed.ts` — vide les tables puis insere 2 users, 1 serie
  (5 episodes, 4 persos), 1 session, et une tier list d'exemple a
  l'episode 3.

## Commandes
- `pnpm dev` — serveur de dev (port 3000)
- `pnpm build` / `pnpm preview`
- `pnpm generate-routes` — regenere `routeTree.gen.ts`
- `pnpm db:generate` — genere une migration a partir de `schema.ts`
- `pnpm db:migrate` — applique les migrations en attente
- `pnpm db:seed` — reinitialise et recharge les donnees de seed
- `pnpm db:studio` — ouvre Drizzle Studio (explorateur de donnees)

## Authentification
- Lien magique par email, un seul ecran `/login` (pas d'inscription
  separee). Server functions dans `src/server/auth/`.
- Token de lien magique : `magic_link_tokens` en base (hash SHA-256 du
  token, pas le token en clair), expiration 15 min, a usage unique.
- Session de connexion : **pas de table DB**. Cookie scelle/chiffre via
  `useSession`/`getSession`/`clearSession` (`@tanstack/react-start/server`,
  primitive native de TanStack Start — equivalent de `iron-session`).
  Cookie `httpOnly`, `sameSite=lax`, `secure` seulement en prod (sinon
  casse sur `http://localhost`). Cle de chiffrement : `SESSION_SECRET`
  dans `.env` (32+ caracteres, generee aleatoirement).
- `authMiddleware` (`src/server/auth/middleware.ts`) protege les server
  functions elles-memes — le garde de route `_authenticated` protege
  uniquement l'UI, pas les RPC (regle centrale de la skill TanStack
  `auth-server-primitives`).
- `originCheckMiddleware` : verification CSRF basique sur les server
  functions POST, comparee a l'origine reelle de la requete (pas a une
  valeur figee), pour rester correcte si le port de dev change.
- Rate limit en memoire (single-process) sur la demande de lien magique —
  voir `src/server/auth/rate-limit.ts`.
- Route de demo protegee : `/account` (sous `src/routes/_authenticated/`).
  Les vraies pages (sessions...) migreront sous `_authenticated` a
  l'Etape 4.
- Envoi d'email : `console.log` en dev pour l'instant (voir PLAN.md
  Backlog pour le vrai fournisseur + la migration prevue vers Better Auth).

## Integration AniList
- Client GraphQL (`src/server/anilist/client.ts`) : `fetch` natif vers
  `https://graphql.anilist.co`, pas de dependance (`graphql-request` etc.)
  — l'API est publique, pas de cle necessaire.
- `src/server/anilist/search.ts` : recherche (titre, poster, nb d'episodes).
- `src/server/anilist/import.ts` : recuperation des personnages, filtree a
  `MAIN`/`SUPPORTING` (exclut `BACKGROUND`), plafonnee a 200 persos par
  anime (`ponytail:` commentaire dans le fichier).
- `src/server/anilist/functions.ts` : server functions exposees
  (`searchAnilistAnime`, `importAnilistAnime`, `listImportedSeries`),
  toutes derriere `authMiddleware`. `importAnilistAnime` est idempotent par
  `anilistId` — reimporter un anime deja present renvoie la serie
  existante au lieu de dupliquer (coherent avec la decision Etape 0 :
  `characters` partage entre sessions).
- Page `/animes` (sous `_authenticated`) : recherche + import + liste des
  animes deja importes. Point de depart pour "choisir un anime importe"
  a l'Etape 4 (creation de session), pas une UI jetable.
- Episodes sans titre (AniList ne les fournit pas de facon fiable) ; si le
  nombre total d'episodes est inconnu (anime en cours de diffusion), les
  lignes `episodes` sont simplement omises — rien dans le schema n'en
  depend strictement (`tier_lists.episode_number` est un entier libre, pas
  une FK vers `episodes`).

## Sessions & membres
- `src/server/sessions/functions.ts` : `createSession`, `joinSessionByCode`,
  `listMySessions`, `getSessionDetail`, toutes derriere `authMiddleware`.
- `getSessionDetail` verifie explicitement que l'utilisateur courant est
  membre de la session demandee (un `sessionId` valide ne suffit pas —
  meme logique que la mise en garde de la skill auth sur la validation de
  forme vs autorisation).
- `joinSessionByCode` n'a **pas** `originCheckMiddleware` : elle est aussi
  appelee depuis le `beforeLoad` (SSR) de `/join/$code`
  (`src/routes/_authenticated/join.$code.tsx`), un appel serveur-vers-serveur
  sans header `Origin` — meme raison que `verifyMagicLink` (Etape 2). Si une
  nouvelle server function doit etre appelable depuis un `beforeLoad`/`loader`,
  ne pas lui mettre `originCheckMiddleware`, sinon elle echoue avec "Origin
  check failed" des qu'elle est invoquee depuis le serveur (pas juste depuis
  un clic client).
- Code d'invitation : `crypto.randomBytes(6).toString('base64url')` (pas de
  verification d'unicite avec retry — collision astronomiquement
  improbable a cette taille, mais a garder en tete si ca devient un
  probleme).
- Header (`src/components/Header.tsx`) recoit `auth` en prop depuis
  `RootDocument` (`Route.useRouteContext()` dans `__root.tsx`) pour afficher
  la nav adaptee (Sessions/Animes/Compte si connecte, sinon Connexion).
- Page d'erreur generique de TanStack Router ("Something went wrong!")
  visible sur acces refuse a une session — pas de error boundary custom
  pour l'instant, prevu a l'Etape 9.

## Edition des metadonnees (Etape 5)
- `createSession` (Etape 4) amorce desormais une ligne `session_characters`
  (`firstAppearanceEpisode = 1`) pour chaque personnage deja importe de la
  serie choisie, en plus de creer la session + la membership. Sans ca,
  l'ecran admin n'aurait rien a afficher.
- `/sessions/$sessionId/admin` (`src/routes/_authenticated/sessions/$sessionId/admin.tsx`) :
  reserve au createur (`requireSessionCreator`, distinct de
  `requireSessionMembership` utilise par `getSessionDetail`). Le lien
  "Gerer les personnages" sur la page de session ne s'affiche que si le
  role de l'utilisateur courant (trouve dans `members`) est `creator`.
- `updateCharacterEpisode` sauvegarde a la perte de focus (`onBlur`) de
  l'input, pas de bouton "enregistrer" separe. Utilise `onConflictDoUpdate`
  sur `session_characters` (upsert) plutot qu'un simple `update`, au cas ou
  la ligne n'existerait pas encore (persos ajoutes a la serie apres la
  creation de la session, cas actuellement rare mais pas exclu).
- `addManualCharacter` cree un `Character` avec `anilistId: null` — visible
  uniquement dans les sessions qui ont explicitement une ligne
  `session_characters` le referencant (donc seulement la session ou il a
  ete ajoute, pas automatiquement dans les autres sessions de la meme serie).

## Editeur de tier list (Etape 6)
- `src/server/tierlists/functions.ts` : `getTierListEditorData` (auto-cree
  la `TierList` + 5 `Tiers` par defaut S/A/B/C/D a la premiere visite d'un
  couple session+episode+user, comme le seeding de `session_characters` a
  l'Etape 5), `setTierContents` (primitif unique de sauvegarde : remplace
  tout le contenu ordonne d'un rang — deplacer un perso vers "non classes"
  ne fait que l'omettre de la liste envoyee pour son rang d'origine, "non
  classes" n'a pas de ligne en base, c'est l'absence de placement),
  `createTier`/`updateTier`/`deleteTier`/`reorderTiers`, `setTierListStatus`.
  Une `TierList` est proprietaire-unique (`userId`) : le controle d'acces
  est un simple `tierList.userId === context.user.id` (`requireTierListOwner`),
  pas besoin de verifier la membership de la session en plus.
- `src/stores/tierListEditor.ts` (Zustand) : etat client ephemere de
  l'editeur — `tiers`, et `containers` (map `'unranked' | String(tierId)`
  -> ids de persos ordonnes). Optimiste pendant le drag (`moveCharacter`
  appele depuis `onDragOver`), persiste vers `setTierContents` seulement a
  `onDragEnd` (le rang source ET le rang destination, pour bien vider
  l'ancien rang cote serveur).
- `/sessions/$sessionId/episode/$episodeNumber` : editeur dnd-kit. Un seul
  `PointerSensor` (`activationConstraint: { distance: 8 }`) gere souris et
  tactile — pas de `TouchSensor` separe. Ids prefixes (`container:...` /
  `character:...`) pour distinguer conteneurs et items dans dnd-kit (les
  deux espaces d'ids se chevauchent sinon, ex. characterId 4 et tierId 4).
  Reordonnancement des **rangs** (pas des persos) via boutons haut/bas
  plutot que drag-and-drop — peu de rangs par liste, le drag-and-drop est
  reserve a l'interaction principale (classer les persos).
- Statut `validated`/`in_progress` : bouton bascule simple, pas de
  verrouillage de l'edition apres validation (pas demande a cette etape).

## Progression par episode (Etape 7)
- `getTierListEditorData` (Etape 6) : a la creation d'une tier list, cherche
  la **derniere** tier list anterieure du meme user+session (pas forcement
  `episodeNumber - 1` : un membre peut sauter des episodes) et copie sa
  structure de rangs + ses placements dans la nouvelle, avec remappage des
  `tierId` (nouveaux rangs crees, pas reutilisation des lignes de
  l'episode precedent — chaque `TierList` reste independante en base).
  Les persos nouvellement debloques n'ont simplement pas de ligne
  `placements` copiee -> ils apparaissent dans "non classes" sans logique
  dediee. Le statut (`in_progress`/`validated`) n'est jamais copie : chaque
  episode redemarre a `in_progress`.
- `listMyTierListStatuses` (`src/server/tierlists/functions.ts`) : renvoie
  les episodes deja commences par l'utilisateur courant pour une session
  (numero + statut), affiches en pastilles sur `/sessions/$sessionId`.
  L'input numerique "Episode" de cette page se pre-remplit avec
  `dernier episode + 1` (reprendre "la ou on s'est arrete").
- Le statut par membre reste volontairement limite a "moi-meme" a cette
  etape ; la comparaison entre membres (statuts + tier lists des autres)
  est le sujet de l'Etape 8, pas duplique ici.

## Comparaison entre membres (Etape 8)
- `getEpisodeComparison` (`src/server/tierlists/functions.ts`) : pour
  chaque membre de la session, recupere sa tier list de l'episode donne
  (si elle existe) et calcule un **rang normalise** par personnage = index
  d'ordre (`order`) du rang qui le contient (0 = le plus haut). C'est ce
  qui permet de comparer deux membres meme si leurs rangs ont des noms/
  couleurs/nombre totalement differents (ex. "God Tier" vs "S") : seul
  l'ordre relatif compte, pas le libelle.
- Stats calculees uniquement sur les persos ranges par **au moins 2**
  membres (sinon "ecart" n'a pas de sens) : `spread` = max(rang) -
  min(rang) par perso ; "le plus clivant" = spread max ; "le plus
  consensuel" = spread min ; "ecart de rang moyen" = moyenne des spreads
  sur tous les persos compares. Ne pretend pas etre une vraie stat
  (ex-aequo pas geres finement, `reduce` prend juste le premier trouve) —
  suffisant pour une tier list entre amis, pas un outil de data science.
- `/sessions/$sessionId/episode/$episodeNumber/compare` : deux vues
  togglables, "cote a cote" (une colonne par membre, ses rangs empiles) et
  "tableau" (lignes = persos, colonnes = membres, cellule = nom du rang du
  membre pour ce perso, ou "—" si non classe/pas de tier list).
- **Piege routing** : ce fichier est nomme
  `episode.$episodeNumber_.compare.tsx` (underscore avant `.compare`), pas
  `episode.$episodeNumber.compare.tsx`. Sans le `_`, TanStack Router traite
  `compare` comme un enfant de la route `episode.$episodeNumber` (meme URL
  cible), ce qui exige que le composant parent (l'editeur de tier list)
  rende un `<Outlet/>` pour afficher l'enfant — sinon la page `/compare`
  affiche silencieusement le contenu de l'EDITEUR au lieu de la
  comparaison. Le `_` dit au generateur de routes "meme chemin d'URL, mais
  route independante, pas de nesting parent/enfant". A appliquer a tout
  futur fichier de route qui prolonge le chemin d'une route existante sans
  vouloir en devenir un enfant visuel.

## Acces invite (Etape 10)
- Decision : seuls les vrais comptes (lien magique) peuvent creer une
  session / importer un anime ; toute autre personne peut rejoindre une
  session via son lien d'invitation sans creer de compte email, en tant
  qu'"invite" (pseudo uniquement).
- Un invite reste un `users` normal (`isGuest: true`, `email: null`,
  `name` = pseudo) plutot qu'une identite 100% cookie a part — decision
  prise pour eviter de toucher les FK `userId` de `memberships`,
  `tierLists`, `placements` (deja NOT NULL vers `users.id`) : zero
  migration sur ces tables, `authMiddleware` fonctionne tel quel puisqu'un
  invite est juste une ligne `users` de plus.
- `joinSessionAsGuest` (`src/server/sessions/functions.ts`) : cree la
  ligne `users` invite + la `membership` + pose le cookie de session, dans
  la meme requete. Pas de `authMiddleware` sur cette fonction (elle cree
  justement la toute premiere session cookie de cet invite) — protegee
  seulement par `originCheckMiddleware` + un rate-limit par IP (memes
  primitives que `requestMagicLink`, Etape 2).
- Deux groupes de routes paralleles a la racine : `_authenticated` (exige
  un vrai compte — `context.auth.user?.isGuest` rejete en plus de
  `!isAuthenticated`) pour `/sessions` (liste + creation), `/animes`,
  `/account` ; `_member` (invite OU vrai compte, seul `isAuthenticated`
  compte) pour tout `/sessions/$sessionId/*` (vue, editeur de tier list,
  comparaison, admin). L'admin reste protegee par `requireSessionCreator`
  cote serveur — un invite ne peut jamais etre createur, pas besoin de
  gate supplementaire.
- `/join/$code` (racine, hors `_authenticated`/`_member` : doit rester
  accessible sans aucune session) : si `context.auth.isAuthenticated` est
  deja vrai (compte ou invite), rejoint directement et redirige comme
  avant. Sinon affiche un choix pseudo (invite) / lien vers `/login`
  (compte existant, meme limite qu'a l'Etape 2 : recliquer le lien apres
  connexion, pas de redirect-back).
- `createSession` refuse explicitement `context.user.isGuest` (le garde de
  route `_authenticated` suffirait normalement, mais les server functions
  restent appelables directement — meme principe que `authMiddleware`
  protegeant les RPC independamment de l'UI, cf. section Architecture).
- Header : masque Sessions/Animes/Compte pour un invite (`auth.user.isGuest`),
  affiche son pseudo a la place.

## Piege critique : `pg`/`db` ne doit jamais etre importable cote client
`src/db/client.ts` importe `pg` (driver Postgres), qui reference `Buffer`
(global Node) au chargement du module (`postgres-bytea`, une dependance de
`pg-types`). Si ce module est jamais importe/execute cote navigateur, ca
plante immediatement avec `ReferenceError: Buffer is not defined` — et vu
que l'evaluation d'un module ES est faite au chargement (pas seulement a
l'appel), meme un import jamais utilise suffit a tout casser (hydratation
React silencieusement cassee sur **toute l'app**, pas juste la page
concernee).

En mode dev, TanStack Start ne "strip" pas automatiquement les imports
haut-de-fichier des `server/**/functions.ts` cote client (contrairement au
corps des `.handler()` qui est bien scinde) — `db/client.ts` reste donc
atteignable depuis n'importe quel fichier client import (route/composant)
qui importe directement un fichier `server/**/functions.ts` (pattern
utilise partout dans ce projet). Ca a fonctionné par chance pendant les
etapes precedentes (cache de pre-bundling Vite qui evitait par hasard la
ligne fautive de `postgres-bytea`) jusqu'a ce qu'un `rm -rf node_modules`
+ nouvelles dependances force un re-bundling qui l'a expose, cassant
l'hydratation de **toutes** les pages (pas seulement les nouvelles).

Fix definitif : `src/db/client.ts` commence par
`import '@tanstack/react-start/server-only'` — marqueur a effet de bord
reconnu par le plugin vite de TanStack Start (`import-protection`), qui
remplace ce module par un stub vide des qu'un fichier cote client tente de
l'importer (directement ou transitivement), au lieu de laisser le vrai
`pg` être charge et planter. Si un futur module doit toucher `pg`/`db`
directement (pas via `createServerFn`), lui ajouter le meme import en
premiere ligne.

## Gotchas
- `pnpm-workspace.yaml` doit garder un champ `packages:` (ici `["."]`)
  sinon `pnpm add` echoue avec "packages field missing or empty". Comme ce
  champ fait de ce dossier une racine de workspace, `pnpm add` y demande
  explicitement `-w` (normal, pas un bug).
- Les scripts qui ont besoin de `.env` (ex. `db:seed`) sont lances via
  `node --env-file=.env --import tsx ...` : support natif Node 20.6+, pas
  de dependance `dotenv` ajoutee. `drizzle-kit`, lui, lit `.env` tout seul.
- `pnpm add`/`pnpm install` peut echouer avec `ERR_PNPM_UNEXPECTED_STORE`
  si deux versions de pnpm tournent sur la machine (store v10 vs v11).
  Fix : `rm -rf node_modules && pnpm install` pour relier au store courant.
- Si le port 3000 est deja pris (ex. un autre `pnpm dev` ouvert), Vite
  bascule sur 3001+ automatiquement. Verifier `Get-NetTCPConnection -LocalPort
  3000,3001` avant de lancer un nouveau `pnpm dev` : plusieurs instances
  oubliees en arriere-plan finissent par se marcher dessus (cookies de session
  partages entre ports sur `localhost`, logs entremeles).
- Si le terminal du serveur dev se remplit d'un flot ininterrompu de lignes
  `[vite] (client) [console.error] [Server] ...` qui s'auto-repetent et
  grossissent sans fin : c'est une boucle de retroaction du pipe de console
  du plugin devtools (un warning cote client re-remonte au serveur qui le
  re-diffuse, etc.), pas un bug applicatif. Ca part typiquement d'une vraie
  erreur ponctuelle (voir le piege `pg`/`Buffer` ci-dessus) — tuer le process
  dev et relancer suffit une fois la cause racine corrigee ; sinon le log
  n'en est qu'un symptome bruyant a ignorer.

## Etat du projet
Voir `PLAN.md` pour la todo list detaillee par etape et son etat
d'avancement. Etape courante : Etapes 6-8 terminees (editeur de tier list, progression
par episode, comparaison) + un sous-point de l'Etape 9 (error boundary
stylee) + Etape 10 terminee (acces invite sans compte). L'utilisateur a
demande d'enchainer les etapes de maniere autonome, sans attendre de
validation a chaque etape (derogation ponctuelle a la regle habituelle
"plan puis validation") ; l'Etape 10 elle-meme a ete validee explicitement
avec l'utilisateur avant implementation (choix invite = ligne `users`
plutot qu'identite 100% cookie, cf. section Acces invite). Reste de
l'Etape 9 (icones PNG multi-tailles, vrai offline avec cache API/donnees,
`pendingComponent`, passe accessibilite) volontairement mis en pause : ce
sont des decisions d'architecture/scope (notamment la strategie de cache
offline) qui meritent une validation explicite avant implementation, par
la regle generale du projet (cf. section Notes).

## Notes
- Pas de suppression du contenu genere par le CLI sans raison explicite.
  Le Header/la home page affichent encore le branding "TanStack Start" du
  starter — a remplacer par le vrai contenu TierWatch a partir de l'Etape 4
  (sessions) plutot que maintenant.
- Toute decision d'architecture non triviale doit etre validee avec
  l'utilisateur avant implementation (cf. workflow : plan puis validation a
  chaque etape, voir PLAN.md).
