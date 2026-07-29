import { defineConfig, type Plugin } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// `pg` (driver Postgres, utilise dans src/db/client.ts) charge `postgres-bytea`,
// qui reference `Buffer` (global Node) au chargement du module. `db/client.ts`
// est importe par tous les `server/**/functions.ts` (pattern etabli : les
// routes/composants client importent directement les server functions), donc
// `pg` reste techniquement atteignable depuis le bundle client meme si son
// contenu reel n'y est jamais execute -> ca suffit a planter l'hydratation
// (`ReferenceError: Buffer is not defined`) des qu'un bundler le charge pour
// de vrai cote navigateur. On le remplace par un stub uniquement pour
// l'environnement client (dev ET build) ; le vrai `pg` reste utilise cote
// serveur, ou le code de src/db/client.ts s'execute reellement.
function stubPgForClient(): Plugin {
  const STUB_ID = '\0stub:pg'
  return {
    name: 'stub-pg-for-client',
    resolveId(source) {
      if (source === 'pg' && this.environment?.name === 'client') return STUB_ID
    },
    load(id) {
      if (id === STUB_ID) return 'export const Pool = class {}'
    },
  }
}

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [devtools(), tailwindcss(), tanstackStart(), viteReact(), stubPgForClient()],
})

export default config
