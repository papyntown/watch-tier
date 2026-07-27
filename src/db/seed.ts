import { db } from './client'
import {
  characters,
  episodes,
  memberships,
  placements,
  series,
  sessionCharacters,
  sessions,
  tierLists,
  tiers,
  users,
} from './schema'

async function main() {
  // Ordre inverse des FK pour repartir d'une base propre a chaque run.
  await db.delete(placements)
  await db.delete(tiers)
  await db.delete(tierLists)
  await db.delete(sessionCharacters)
  await db.delete(memberships)
  await db.delete(sessions)
  await db.delete(characters)
  await db.delete(episodes)
  await db.delete(series)
  await db.delete(users)

  const [alice] = await db
    .insert(users)
    .values({ email: 'alice@example.com', name: 'Alice' })
    .returning()
  const [bob] = await db
    .insert(users)
    .values({ email: 'bob@example.com', name: 'Bob' })
    .returning()

  const [oneTest] = await db
    .insert(series)
    .values({
      anilistId: 1,
      title: 'One Test Anime',
      posterUrl: null,
      episodeCount: 5,
    })
    .returning()

  await db.insert(episodes).values(
    Array.from({ length: 5 }, (_, i) => ({
      seriesId: oneTest.id,
      number: i + 1,
      title: `Episode ${i + 1}`,
    })),
  )

  const characterSeed = [
    { name: 'Heroine', firstAppearanceEpisode: 1 },
    { name: 'Rival', firstAppearanceEpisode: 1 },
    { name: 'Mentor', firstAppearanceEpisode: 2 },
    { name: 'Antagonist', firstAppearanceEpisode: 4 },
  ]
  const insertedCharacters = await db
    .insert(characters)
    .values(
      characterSeed.map((c) => ({
        seriesId: oneTest.id,
        name: c.name,
        imageUrl: null,
        role: 'MAIN',
      })),
    )
    .returning()

  const [testSession] = await db
    .insert(sessions)
    .values({
      seriesId: oneTest.id,
      creatorId: alice.id,
      name: 'Soiree entre amis',
      inviteCode: 'TEST1234',
    })
    .returning()

  await db.insert(memberships).values([
    { sessionId: testSession.id, userId: alice.id, role: 'creator' },
    { sessionId: testSession.id, userId: bob.id, role: 'member' },
  ])

  await db.insert(sessionCharacters).values(
    insertedCharacters.map((char, i) => ({
      sessionId: testSession.id,
      characterId: char.id,
      firstAppearanceEpisode: characterSeed[i].firstAppearanceEpisode,
    })),
  )

  const [aliceTierList] = await db
    .insert(tierLists)
    .values({
      userId: alice.id,
      sessionId: testSession.id,
      episodeNumber: 3,
      status: 'in_progress',
    })
    .returning()

  const tierSeed = [
    { name: 'S', color: '#e0b84f', order: 0 },
    { name: 'A', color: '#4fb8b2', order: 1 },
    { name: 'B', color: '#2f6a4a', order: 2 },
  ]
  const insertedTiers = await db
    .insert(tiers)
    .values(tierSeed.map((t) => ({ tierListId: aliceTierList.id, ...t })))
    .returning()

  // Seul les 3 persos debloques a l'episode 3 (firstAppearanceEpisode <= 3)
  // sont place: Heroine, Rival, Mentor -- pas Antagonist (episode 4).
  await db.insert(placements).values([
    {
      tierListId: aliceTierList.id,
      characterId: insertedCharacters[0].id,
      tierId: insertedTiers[0].id,
      position: 0,
    },
    {
      tierListId: aliceTierList.id,
      characterId: insertedCharacters[1].id,
      tierId: insertedTiers[1].id,
      position: 0,
    },
    {
      tierListId: aliceTierList.id,
      characterId: insertedCharacters[2].id,
      tierId: insertedTiers[2].id,
      position: 0,
    },
  ])

  console.log('Seed termine.')
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => process.exit())
