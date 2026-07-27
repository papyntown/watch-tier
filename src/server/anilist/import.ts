import { queryAniList } from './client'

const MAX_CHARACTERS = 200
const PER_PAGE = 50

interface AnimeDetails {
  id: number
  title: { romaji: string | null; english: string | null }
  coverImage: { large: string | null }
  episodes: number | null
}

const ANIME_DETAILS_QUERY = `
  query AnimeDetails($id: Int) {
    Media(id: $id, type: ANIME) {
      id
      title { romaji english }
      coverImage { large }
      episodes
    }
  }
`

export async function fetchAnimeDetails(anilistId: number) {
  const data = await queryAniList<{ Media: AnimeDetails }>(ANIME_DETAILS_QUERY, {
    id: anilistId,
  })
  return data.Media
}

type AniListCharacterRole = 'MAIN' | 'SUPPORTING' | 'BACKGROUND'

interface CharactersPage {
  Media: {
    characters: {
      pageInfo: { hasNextPage: boolean }
      edges: Array<{
        role: AniListCharacterRole
        node: { id: number; name: { full: string | null }; image: { large: string | null } }
      }>
    }
  }
}

const CHARACTERS_QUERY = `
  query Characters($id: Int, $page: Int, $perPage: Int) {
    Media(id: $id, type: ANIME) {
      characters(page: $page, perPage: $perPage, sort: [ROLE, FAVOURITES_DESC]) {
        pageInfo { hasNextPage }
        edges {
          role
          node { id name { full } image { large } }
        }
      }
    }
  }
`

export interface ImportableCharacter {
  anilistId: number
  name: string
  imageUrl: string | null
  role: 'MAIN' | 'SUPPORTING'
}

// ponytail: plafond a 200 persos MAIN/SUPPORTING pour eviter une boucle de
// pagination interminable sur les tres gros animes (One Piece et co.).
export async function fetchAnimeCharacters(anilistId: number) {
  const characters: Array<ImportableCharacter> = []
  let page = 1

  while (characters.length < MAX_CHARACTERS) {
    const data = await queryAniList<CharactersPage>(CHARACTERS_QUERY, {
      id: anilistId,
      page,
      perPage: PER_PAGE,
    })

    for (const edge of data.Media.characters.edges) {
      if (edge.role !== 'MAIN' && edge.role !== 'SUPPORTING') continue
      characters.push({
        anilistId: edge.node.id,
        name: edge.node.name.full ?? 'Sans nom',
        imageUrl: edge.node.image?.large ?? null,
        role: edge.role,
      })
    }

    if (!data.Media.characters.pageInfo.hasNextPage) break
    page += 1
  }

  return characters.slice(0, MAX_CHARACTERS)
}
