import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

// On configure ssl explicitement via l'option `ssl` ci-dessous ; on retire
// `sslmode` de l'URL pour eviter que pg-connection-string parse aussi ce
// parametre et emette son warning de depreciation sur 'require'/'prefer'.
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

export const db = drizzle(pool, { schema })
