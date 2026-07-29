import '@tanstack/react-start/server-only'
import { createServerOnlyFn } from '@tanstack/react-start'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

type Db = ReturnType<typeof drizzle<typeof schema>>

// L'import '@tanstack/react-start/server-only' ci-dessus (effet de bord,
// doit rester la toute premiere ligne) est ce qui protege reellement le
// bundle client : le plugin vite de TanStack Start remplace ce module par
// un stub vide des qu'un fichier client l'importe (directement ou
// transitivement via un `server/**/functions.ts`), AVANT meme d'evaluer
// `import { Pool } from 'pg'` plus bas -> `pg` (et son code bytea qui
// reference `Buffer`, absent du navigateur) n'est jamais charge cote
// client. createServerOnlyFn ci-dessous est une deuxieme barriere (jette
// si jamais appele cote client) mais ne suffit pas seule : en dev, Vite
// sert les modules source sans tree-shaking, donc un import top-level de
// `pg` s'executerait quand meme sans le stub du dessus (cf. CLAUDE.md,
// piege deja rencontre une fois).
const createRealDb = createServerOnlyFn((): Db => {
  // On configure ssl explicitement via l'option `ssl` ci-dessous ; on
  // retire `sslmode` de l'URL pour eviter que pg-connection-string parse
  // aussi ce parametre et emette son warning de depreciation sur
  // 'require'/'prefer'.
  function connectionString() {
    const url = new URL(process.env.DATABASE_URL!)
    url.searchParams.delete('sslmode')
    return url.toString()
  }

  const pool = new Pool({
    connectionString: connectionString(),
    // ponytail: rejectUnauthorized:false avoids local CA-trust issues in dev;
    // revisit if this ever needs to run against a stricter/self-hosted PG.
    ssl: { rejectUnauthorized: false },
  })

  return drizzle(pool, { schema })
})

let instance: Db | undefined

// Proxy plutot qu'un simple appel eager a createRealDb() : garde `db`
// utilisable partout comme avant (`db.select(...)`, `db.transaction(...)`)
// sans toucher aux ~8 fichiers qui l'importent, tout en ne construisant le
// vrai client (et en n'appelant jamais le stub qui jette cote client) qu'a
// la premiere utilisation reelle, jamais au chargement du module.
export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    instance ??= createRealDb()
    const value = Reflect.get(instance as object, prop, instance)
    return typeof value === 'function' ? value.bind(instance) : value
  },
})
