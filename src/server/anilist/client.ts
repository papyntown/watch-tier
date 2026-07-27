const ANILIST_ENDPOINT = 'https://graphql.anilist.co'

export class AniListError extends Error {}

export async function queryAniList<T>(
  query: string,
  variables: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
  })

  const json = await res.json()
  if (!res.ok || json.errors) {
    const message = json.errors?.[0]?.message ?? `AniList request failed (${res.status})`
    throw new AniListError(message)
  }
  return json.data as T
}
