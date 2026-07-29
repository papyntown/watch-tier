import { relations } from 'drizzle-orm'
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'

// email nullable : les invites (isGuest) n'ont pas de compte email, juste
// un pseudo (name) saisi a l'arrivee sur /join/$code.
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').unique(),
  name: text('name'),
  isGuest: boolean('is_guest').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const series = pgTable('series', {
  id: serial('id').primaryKey(),
  anilistId: integer('anilist_id').unique(),
  title: text('title').notNull(),
  posterUrl: text('poster_url'),
  episodeCount: integer('episode_count'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const episodes = pgTable(
  'episodes',
  {
    id: serial('id').primaryKey(),
    seriesId: integer('series_id')
      .notNull()
      .references(() => series.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    title: text('title'),
  },
  (table) => [unique().on(table.seriesId, table.number)],
)

// Personnages : partages entre sessions portant sur la meme serie (un seul
// import AniList reutilisable). L'episode d'apparition est propre a chaque
// session, voir `sessionCharacters` ci-dessous.
export const characters = pgTable('characters', {
  id: serial('id').primaryKey(),
  seriesId: integer('series_id')
    .notNull()
    .references(() => series.id, { onDelete: 'cascade' }),
  anilistId: integer('anilist_id'),
  name: text('name').notNull(),
  imageUrl: text('image_url'),
  role: text('role'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

// Lien magique : token a usage unique pour l'auth par email. La session de
// connexion elle-meme (une fois le lien clique) vit dans un cookie scelle
// (voir src/server/auth/session.ts), pas dans une table.
export const magicLinkTokens = pgTable('magic_link_tokens', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  consumedAt: timestamp('consumed_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

// "Session" = une session de visionnage entre amis (l'entite metier), a ne
// pas confondre avec une session d'authentification (Etape 2).
export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  seriesId: integer('series_id')
    .notNull()
    .references(() => series.id),
  creatorId: integer('creator_id')
    .notNull()
    .references(() => users.id),
  name: text('name').notNull(),
  inviteCode: text('invite_code').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const memberships = pgTable(
  'memberships',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['creator', 'member'] })
      .notNull()
      .default('member'),
    joinedAt: timestamp('joined_at').notNull().defaultNow(),
  },
  (table) => [unique().on(table.sessionId, table.userId)],
)

// Surcharge par session : firstAppearanceEpisode (+ persos ajoutes
// manuellement) sans dupliquer nom/image quand plusieurs sessions
// partagent la meme serie.
export const sessionCharacters = pgTable(
  'session_characters',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    characterId: integer('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    firstAppearanceEpisode: integer('first_appearance_episode')
      .notNull()
      .default(1),
    addedManually: boolean('added_manually').notNull().default(false),
  },
  (table) => [unique().on(table.sessionId, table.characterId)],
)

export const tierLists = pgTable(
  'tier_lists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sessionId: integer('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    episodeNumber: integer('episode_number').notNull(),
    status: text('status', { enum: ['in_progress', 'validated'] })
      .notNull()
      .default('in_progress'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [unique().on(table.userId, table.sessionId, table.episodeNumber)],
)

export const tiers = pgTable('tiers', {
  id: serial('id').primaryKey(),
  tierListId: integer('tier_list_id')
    .notNull()
    .references(() => tierLists.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  color: text('color').notNull(),
  order: integer('order').notNull(),
})

export const placements = pgTable(
  'placements',
  {
    id: serial('id').primaryKey(),
    tierListId: integer('tier_list_id')
      .notNull()
      .references(() => tierLists.id, { onDelete: 'cascade' }),
    characterId: integer('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    tierId: integer('tier_id')
      .notNull()
      .references(() => tiers.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
  },
  (table) => [unique().on(table.tierListId, table.characterId)],
)

export const usersRelations = relations(users, ({ many }) => ({
  sessionsCreated: many(sessions),
  memberships: many(memberships),
  tierLists: many(tierLists),
}))

export const seriesRelations = relations(series, ({ many }) => ({
  episodes: many(episodes),
  characters: many(characters),
  sessions: many(sessions),
}))

export const episodesRelations = relations(episodes, ({ one }) => ({
  series: one(series, { fields: [episodes.seriesId], references: [series.id] }),
}))

export const charactersRelations = relations(characters, ({ one, many }) => ({
  series: one(series, {
    fields: [characters.seriesId],
    references: [series.id],
  }),
  sessionCharacters: many(sessionCharacters),
  placements: many(placements),
}))

export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  series: one(series, { fields: [sessions.seriesId], references: [series.id] }),
  creator: one(users, {
    fields: [sessions.creatorId],
    references: [users.id],
  }),
  memberships: many(memberships),
  sessionCharacters: many(sessionCharacters),
  tierLists: many(tierLists),
}))

export const membershipsRelations = relations(memberships, ({ one }) => ({
  session: one(sessions, {
    fields: [memberships.sessionId],
    references: [sessions.id],
  }),
  user: one(users, { fields: [memberships.userId], references: [users.id] }),
}))

export const sessionCharactersRelations = relations(
  sessionCharacters,
  ({ one }) => ({
    session: one(sessions, {
      fields: [sessionCharacters.sessionId],
      references: [sessions.id],
    }),
    character: one(characters, {
      fields: [sessionCharacters.characterId],
      references: [characters.id],
    }),
  }),
)

export const tierListsRelations = relations(tierLists, ({ one, many }) => ({
  user: one(users, { fields: [tierLists.userId], references: [users.id] }),
  session: one(sessions, {
    fields: [tierLists.sessionId],
    references: [sessions.id],
  }),
  tiers: many(tiers),
  placements: many(placements),
}))

export const tiersRelations = relations(tiers, ({ one, many }) => ({
  tierList: one(tierLists, {
    fields: [tiers.tierListId],
    references: [tierLists.id],
  }),
  placements: many(placements),
}))

export const placementsRelations = relations(placements, ({ one }) => ({
  tierList: one(tierLists, {
    fields: [placements.tierListId],
    references: [tierLists.id],
  }),
  character: one(characters, {
    fields: [placements.characterId],
    references: [characters.id],
  }),
  tier: one(tiers, { fields: [placements.tierId], references: [tiers.id] }),
}))
