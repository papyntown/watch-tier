// ponytail: limiteur en memoire, un seul process — a remplacer par un store
// partage (Redis, etc.) si l'app tourne un jour sur plusieurs instances, ou
// a supprimer si Better Auth prend le relais (voir PLAN.md, backlog auth).
const buckets = new Map<string, { count: number; resetAt: number }>()

export function checkRateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (bucket.count >= max) return false
  bucket.count += 1
  return true
}
