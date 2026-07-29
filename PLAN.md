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
- [x] Drag-and-drop des personnages entre rangs et vers "non classes"
      (dnd-kit, `/sessions/$sessionId/episode/$episodeNumber`)
- [x] Drag-and-drop tactile via `PointerSensor` (gere souris et tactile,
      pas besoin de `TouchSensor` separe avec dnd-kit v6+)
- [x] N'afficher que les persos debloques pour l'episode courant
      (`firstAppearanceEpisode <= N`, filtre cote serveur)
- [x] CRUD des rangs (ajout, renommage, couleur, suppression) — reordonnancement
      via boutons haut/bas plutot que drag-and-drop des rangs eux-memes
      (peu de rangs, le drag est reserve aux persos, cf. CLAUDE.md)
- [x] Sauvegarde de la tier list (user + session + episode) + validation —
      tier list auto-creee (5 rangs par defaut) a la premiere visite d'un
      episode, sauvegarde immediate a chaque action (pas de bouton
      "enregistrer" separe)

## Etape 7 — Progression episode par episode
- [x] Selecteur d'episode dans la session — champ numerique pre-rempli avec
      le prochain episode non encore commence + liste des episodes deja
      commences (pastille de statut, lien direct vers l'editeur)
- [x] Reporter les placements de l'episode N-1 vers N + ajouter les nouveaux
      persos debloques — reprend en fait la **derniere** tier list
      anterieure existante (pas forcement N-1, au cas ou des episodes sont
      sautes) ; nouveaux persos debloques = pas de placement -> tombent
      dans "non classes" naturellement
- [x] Statut « valide / en cours » par membre et par episode — visible pour
      soi-meme sur la page de session (badge par episode) ; la vue
      comparative entre membres est l'objet de l'Etape 8

## Etape 8 — Comparaison
- [x] Ecran comparaison des tier lists des membres pour un episode donne —
      `/sessions/$sessionId/episode/$episodeNumber/compare`
- [x] Vue cote a cote (colonnes par membre) / superposee (tableau
      personnage x membre), togglable
- [x] Stats : perso le plus clivant, consensus, ecart de rang moyen — voir
      CLAUDE.md pour la definition exacte (basee sur l'ordre des rangs,
      pas leur nom)

## Etape 9 — Finitions PWA
- [ ] Installabilite, icones (set complet multi-tailles/PNG), offline reel (cache API/donnees, gestion de mise a jour)
- [x] Etats d'erreur — `errorComponent` sur la racine (`src/routes/__root.tsx`)
      remplace la page generique "Something went wrong!" de TanStack Router
      par une page stylee affichant `error.message` (deja redige en
      francais cote serveur, ex. "Acces refuse.")
- [ ] Etats de chargement / vides (restant : `pendingComponent` sur les
      routes a chargement lent, ex. l'editeur de tier list)
- [ ] Passe responsive et accessibilite (cibles tactiles, contraste) —
      voir suggestion en cours pour l'editeur de tier list (clavier +
      taille des boutons ↑/↓/Supprimer)

## Etape 10 — Acces invite (sans compte)
- [x] Decision : un invite est un vrai `users` (email nullable, `isGuest`),
      pas une identite 100% cookie — zero changement de schema sur
      memberships/tierLists/placements (cf. CLAUDE.md)
- [x] `/join/$code` accessible sans etre connecte : formulaire pseudo ->
      `joinSessionAsGuest` (cree le compte invite + rejoint + pose le
      cookie de session), ou lien vers `/login` pour un compte existant
- [x] Nouveau groupe de routes `_member` (invite ou compte, contrairement
      a `_authenticated` qui exige un vrai compte) pour
      `/sessions/$sessionId/*` (vue, editeur de tier list, comparaison,
      admin) — seul `/sessions` (liste+creation), `/animes` et `/account`
      restent sous `_authenticated`
- [x] `createSession` refuse les invites (`context.user.isGuest`) ; seul un
      vrai compte peut creer une session ou importer un anime
- [x] Header : masque Sessions/Animes/Compte pour un invite, affiche son
      pseudo a la place

## Backlog (hors etapes numerotees)
- [ ] Remplacer l'envoi email console-log (Etape 2) par un vrai
      fournisseur (Resend/SMTP) avant tout usage avec d'autres personnes
      que soi-meme.
- [ ] Migrer l'authentification custom (lien magique + cookie scelle)
      vers **Better Auth** (https://www.better-auth.com/docs/integrations/tanstack),
      demande explicitement par l'utilisateur une fois le flux custom
      valide. Remplacera probablement `magic_link_tokens`,
      `src/server/auth/*` et le systeme de rate-limit/CSRF maison.
