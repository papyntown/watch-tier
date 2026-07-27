import { queryAniList } from './client'

export interface AniListSearchResult {
  id: number
  title: { romaji: string | null; english: string | null }
  coverImage: { large: string | null }
  episodes: number | null
  format: string | null
  status: string | null
}

const SEARCH_QUERY = `
  query Search($search: String, $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
        id
        title { romaji english }
        coverImage { large }
        episodes
        format
        status
      }
    }
  }
`

export async function searchAnimeOnAniList(search: string) {
  const data = await queryAniList<{ Page: { media: Array<AniListSearchResult> } }>(
    SEARCH_QUERY,
    { search, page: 1, perPage: 10 },
  )
  return data.Page.media
}
