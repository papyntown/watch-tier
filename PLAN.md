# PLAN.md — TierWatch

Ce fichier est la todo list de reference du projet, tenue a jour au fil des
etapes. Chaque etape est validee par l'utilisateur avant d'etre commencee ;
les cases sont cochees au fur et a mesure.

## Etape 0 — Cadrage & fondations
- [x] Initialiser le projet TanStack Start + TypeScript (deja fait via le
      CLI TanStack : file-router, TypeScript, pnpm — voir AGENTS.md)
- [x] Configurer Tailwind (mobile-first) et le manifest PWA + service worker
      (Tailwind v4 mobile-first par defaut ; `public/manifest.webmanifest`,
      `public/icons/icon.svg`, `public/service-worker.js`, enregistrement
      dans `src/routes/__root.tsx`)
- [x] Rediger CLAUDE.md (stack, conventions, archi, commandes)
- [x] Poser la structure de dossiers (routes, server, db, components, stores)
      — documentee dans CLAUDE.md ; les dossiers `server/`, `db/`, `stores/`
      seront crees avec leur premier contenu reel aux Etapes 1 et 3

## Etape 1 — Base de donnees & schema
- [x] Configurer PostgreSQL + Drizzle (Neon hebergee, driver `pg` standard,
      connexion via `DATABASE_URL` dans `.env`)
- [x] Modeliser : User, Session, Membership, Series, Episode, Character,
      Tier, TierList, Placement — + `session_characters` (surcharge par
      session de `firstAppearanceEpisode`, decision Etape 0)
- [x] Generer et appliquer la premiere migration (`src/db/migrations/0000_...sql`)
- [x] Ajouter des donnees de seed pour tester (`pnpm db:seed`)

## Etape 2 — Auth
- [x] Decision : authentification par **lien magique** (email), pas de mot de passe stocke
- [x] Mettre en place l'auth (envoi du lien, verification du token) —
      email envoye via `console.log` en dev pour l'instant (voir Backlog)
- [x] Sessions/cookies cote serveur, route protegee — cookie scelle
      (`useSession`/`getSession`/`clearSession` de TanStack Start, pas de
      table `auth_sessions`) + `/_authenticated` (route de demo `/account`)
      + `authMiddleware` sur les server functions (pas juste la route)
- [x] Ecrans connexion / inscription responsive — un seul ecran `/login`
      (email -> lien magique), pas de formulaire d'inscription separe :
      avec un lien magique, entrer son email cree le compte au premier
      clic sur le lien s'il n'existe pas deja

## Etape 3 — Integration AniList
- [x] Client GraphQL AniList cote serveur (`fetch` natif, pas de dependance,
      `src/server/anilist/client.ts`)
- [x] Recherche d'anime (titre -> id, poster, nb d'episodes) —
      `searchAnilistAnime`, page `/animes`
- [x] Recuperation des personnages (nom, image, role MAIN/SUPPORTING) —
      `BACKGROUND` exclu, plafond de 200 persos par import
- [x] Import d'un anime dans la DB (serie + episodes + persos) — idempotent
      par `anilistId` (pas de doublon si deja importe), `firstAppearanceEpisode`
      par defaut = 1 gere par `session_characters` a l'Etape 5 (pas ici, vu
      que c'est une donnee par session, cf. decision Etape 0)

## Etape 4 — Sessions & membres
- [x] Creer une session (choisir un anime importe) — `/sessions`, cree la
      session + la membership `creator` en transaction
- [x] Generer un code/lien d'invitation — code aleatoire (`crypto.randomBytes`),
      lien `/join/$code`
- [x] Rejoindre une session via code — formulaire manuel sur `/sessions`
      (`joinSessionByCode`) + lien direct `/join/$code`, idempotent
- [x] Liste « mes sessions » + role createur/admin — badge Createur/Membre
      par session sur `/sessions` et `/sessions/$sessionId`

## Etape 5 — Edition des metadonnees (le point dur)
- [x] Ecran admin : liste des persos de la session — `/sessions/$sessionId/admin`,
      reserve au createur (`requireSessionCreator`)
- [x] Editer `firstAppearanceEpisode` de chaque perso — input nombre,
      sauvegarde a la perte de focus (`updateCharacterEpisode`, upsert)
- [x] Ajouter manuellement un perso manquant (nom + image + episode) —
      `addManualCharacter`, cree le Character (anilistId null) + sa ligne
      `session_characters` (`addedManually: true`)
- [x] Decider portee : metadonnees propres a la session — deja tranche a
      l'Etape 0 (`session_characters`) ; `createSession` amorce desormais
      ces lignes a episode 1 pour tous les persos deja importes de la serie

## Etape 6 — Editeur de tier list (coeur de l'app)
- [ ] Reprendre la maquette Claude Design (rangs editables + drag-and-drop)
- [ ] Adapter le drag-and-drop au web tactile (dnd-kit)
- [ ] N'afficher que les persos debloques pour l'episode courant (`firstAppearanceEpisode <= N`)
- [ ] CRUD des rangs (ajout, renommage, couleur, ordre, suppression)
- [ ] Sauvegarde de la tier list (user + session + episode) + validation

## Etape 7 — Progression episode par episode
- [ ] Selecteur d'episode dans la session
- [ ] Reporter les placements de l'episode N-1 vers N + ajouter les nouveaux persos debloques
- [ ] Statut « valide / en cours » par membre et par episode

## Etape 8 — Comparaison
- [ ] Ecran comparaison des tier lists des membres pour un episode donne
- [ ] Vue cote a cote / superposee
- [ ] Stats : perso le plus clivant, consensus, ecart de rang moyen

## Etape 9 — Finitions PWA
- [ ] Installabilite, icones (set complet multi-tailles/PNG), offline reel (cache API/donnees, gestion de mise a jour)
- [ ] Etats de chargement / erreurs / vides
- [ ] Passe responsive et accessibilite (cibles tactiles, contraste)

## Backlog (hors etapes numerotees)
- [ ] Remplacer l'envoi email console-log (Etape 2) par un vrai
      fournisseur (Resend/SMTP) avant tout usage avec d'autres personnes
      que soi-meme.
- [ ] Migrer l'authentification custom (lien magique + cookie scelle)
      vers **Better Auth** (https://www.better-auth.com/docs/integrations/tanstack),
      demande explicitement par l'utilisateur une fois le flux custom
      valide. Remplacera probablement `magic_link_tokens`,
      `src/server/auth/*` et le systeme de rate-limit/CSRF maison.
