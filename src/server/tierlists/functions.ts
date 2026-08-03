import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, lt, lte, sql } from "drizzle-orm";
import { z } from "zod";
import {
    characters,
    memberships,
    placements,
    sessionCharacters,
    sessions,
    tierLists,
    tiers,
    users,
} from "../../db/schema";
import { authMiddleware, originCheckMiddleware } from "../auth/middleware";
import { requireSessionMembership } from "../sessions/functions";

const DEFAULT_TIERS = [
    { name: "S", color: "#ef4444" },
    { name: "A", color: "#f97316" },
    { name: "B", color: "#eab308" },
    { name: "C", color: "#22c55e" },
    { name: "D", color: "#3b82f6" },
];

async function requireTierListOwner(tierListId: number, userId: number) {
    const { db } = await import("../../db/client");

    const [tierList] = await db
        .select()
        .from(tierLists)
        .where(eq(tierLists.id, tierListId))
        .limit(1);
    if (!tierList || tierList.userId !== userId)
        throw new Error("Acces refuse.");
    return tierList;
}

export const getTierListEditorData = createServerFn({ method: "GET" })
    .middleware([authMiddleware])
    .validator(
        z.object({
            sessionId: z.number().int().positive(),
            episodeNumber: z.number().int().min(1),
        }),
    )
    .handler(async ({ data, context }) => {
        const { db } = await import("../../db/client");

        await requireSessionMembership(data.sessionId, context.user.id);

        const [session] = await db
            .select()
            .from(sessions)
            .where(eq(sessions.id, data.sessionId))
            .limit(1);
        if (!session) throw new Error("Session introuvable.");

        let [tierList] = await db
            .select()
            .from(tierLists)
            .where(
                and(
                    eq(tierLists.userId, context.user.id),
                    eq(tierLists.sessionId, data.sessionId),
                    eq(tierLists.episodeNumber, data.episodeNumber),
                ),
            )
            .limit(1);

        if (!tierList) {
            // Reprend la derniere tier list anterieure (structure des rangs +
            // placements) plutot que de repartir a vide, meme si l'utilisateur a
            // saute des episodes. Les nouveaux persos debloques depuis n'ont pas
            // de placement -> ils tombent naturellement dans "non classes".
            const [previous] = await db
                .select()
                .from(tierLists)
                .where(
                    and(
                        eq(tierLists.userId, context.user.id),
                        eq(tierLists.sessionId, data.sessionId),
                        lt(tierLists.episodeNumber, data.episodeNumber),
                    ),
                )
                .orderBy(desc(tierLists.episodeNumber))
                .limit(1);

            tierList = await db.transaction(async (tx) => {
                const [created] = await tx
                    .insert(tierLists)
                    .values({
                        userId: context.user.id,
                        sessionId: data.sessionId,
                        episodeNumber: data.episodeNumber,
                    })
                    .returning();

                if (previous) {
                    const previousTiers = await tx
                        .select()
                        .from(tiers)
                        .where(eq(tiers.tierListId, previous.id))
                        .orderBy(asc(tiers.order));

                    const tierIdMap = new Map<number, number>();
                    for (const t of previousTiers) {
                        const [newTier] = await tx
                            .insert(tiers)
                            .values({
                                tierListId: created.id,
                                name: t.name,
                                color: t.color,
                                order: t.order,
                            })
                            .returning();
                        tierIdMap.set(t.id, newTier.id);
                    }

                    const previousPlacements = await tx
                        .select()
                        .from(placements)
                        .where(eq(placements.tierListId, previous.id));

                    if (previousPlacements.length > 0) {
                        await tx.insert(placements).values(
                            previousPlacements.map((p) => ({
                                tierListId: created.id,
                                tierId: tierIdMap.get(p.tierId)!,
                                characterId: p.characterId,
                                position: p.position,
                            })),
                        );
                    }
                } else {
                    await tx.insert(tiers).values(
                        DEFAULT_TIERS.map((t, i) => ({
                            tierListId: created.id,
                            name: t.name,
                            color: t.color,
                            order: i,
                        })),
                    );
                }

                return created;
            });
        }

        const tierRows = await db
            .select()
            .from(tiers)
            .where(eq(tiers.tierListId, tierList.id))
            .orderBy(asc(tiers.order));

        const placementRows = await db
            .select()
            .from(placements)
            .where(eq(placements.tierListId, tierList.id))
            .orderBy(asc(placements.position));

        const unlockedCharacters = await db
            .select({
                id: characters.id,
                name: characters.name,
                imageUrl: characters.imageUrl,
            })
            .from(sessionCharacters)
            .innerJoin(
                characters,
                eq(sessionCharacters.characterId, characters.id),
            )
            .where(
                and(
                    eq(sessionCharacters.sessionId, data.sessionId),
                    lte(
                        sessionCharacters.firstAppearanceEpisode,
                        data.episodeNumber,
                    ),
                ),
            );

        return {
            session,
            tierList,
            tiers: tierRows,
            placements: placementRows,
            characters: unlockedCharacters,
        };
    });

export const listMyTierListStatuses = createServerFn({ method: "GET" })
    .middleware([authMiddleware])
    .validator(z.object({ sessionId: z.number().int().positive() }))
    .handler(async ({ data, context }) => {
        await requireSessionMembership(data.sessionId, context.user.id);
        const { db } = await import("../../db/client");

        return db
            .select({
                episodeNumber: tierLists.episodeNumber,
                status: tierLists.status,
            })
            .from(tierLists)
            .where(
                and(
                    eq(tierLists.userId, context.user.id),
                    eq(tierLists.sessionId, data.sessionId),
                ),
            )
            .orderBy(asc(tierLists.episodeNumber));
    });

// Un seul primitif de sauvegarde : remplace le contenu (ordonne) d'un rang.
// Deplacer un perso vers "non classes" ne fait qu'appeler ca pour le rang
// source (le perso disparait juste de la liste envoyee) ; deplacer entre deux
// rangs = deux appels, un par rang. "Non classes" n'a pas de ligne en base :
// c'est l'absence de placement.
export const setTierContents = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(
        z.object({
            tierListId: z.number().int().positive(),
            tierId: z.number().int().positive(),
            characterIds: z.array(z.number().int().positive()),
        }),
    )
    .handler(async ({ data, context }) => {
        const { db } = await import("../../db/client");

        await requireTierListOwner(data.tierListId, context.user.id);

        await db.transaction(async (tx) => {
            await tx
                .delete(placements)
                .where(
                    and(
                        eq(placements.tierListId, data.tierListId),
                        eq(placements.tierId, data.tierId),
                    ),
                );

            if (data.characterIds.length > 0) {
                await tx.insert(placements).values(
                    data.characterIds.map((characterId, position) => ({
                        tierListId: data.tierListId,
                        tierId: data.tierId,
                        characterId,
                        position,
                    })),
                );
            }
        });

        return { ok: true };
    });

export const createTier = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(
        z.object({
            tierListId: z.number().int().positive(),
            name: z.string().min(1).max(20),
            color: z.string().min(1),
        }),
    )
    .handler(async ({ data, context }) => {
        await requireTierListOwner(data.tierListId, context.user.id);
        const { db } = await import("../../db/client");

        const [{ maxOrder }] = await db
            .select({
                maxOrder: sql<number>`coalesce(max(${tiers.order}), -1)`,
            })
            .from(tiers)
            .where(eq(tiers.tierListId, data.tierListId));

        const [tier] = await db
            .insert(tiers)
            .values({
                tierListId: data.tierListId,
                name: data.name,
                color: data.color,
                order: Number(maxOrder) + 1,
            })
            .returning();

        return tier;
    });

export const updateTier = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(
        z.object({
            tierId: z.number().int().positive(),
            name: z.string().min(1).max(20).optional(),
            color: z.string().min(1).optional(),
        }),
    )
    .handler(async ({ data, context }) => {
        const { db } = await import("../../db/client");

        const [tier] = await db
            .select()
            .from(tiers)
            .where(eq(tiers.id, data.tierId))
            .limit(1);
        if (!tier) throw new Error("Rang introuvable.");
        await requireTierListOwner(tier.tierListId, context.user.id);

        await db
            .update(tiers)
            .set({
                ...(data.name !== undefined && { name: data.name }),
                ...(data.color !== undefined && { color: data.color }),
            })
            .where(eq(tiers.id, data.tierId));

        return { ok: true };
    });

export const deleteTier = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(z.object({ tierId: z.number().int().positive() }))
    .handler(async ({ data, context }) => {
        const { db } = await import("../../db/client");

        const [tier] = await db
            .select()
            .from(tiers)
            .where(eq(tiers.id, data.tierId))
            .limit(1);
        if (!tier) throw new Error("Rang introuvable.");
        await requireTierListOwner(tier.tierListId, context.user.id);

        // Cascade supprime aussi les placements de ce rang -> les persos
        // retombent simplement dans "non classes" (pas de reaffectation).
        await db.delete(tiers).where(eq(tiers.id, data.tierId));

        return { ok: true };
    });

export const reorderTiers = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(
        z.object({
            tierListId: z.number().int().positive(),
            tierIds: z.array(z.number().int().positive()),
        }),
    )
    .handler(async ({ data, context }) => {
        await requireTierListOwner(data.tierListId, context.user.id);
        const { db } = await import("../../db/client");

        await db.transaction(async (tx) => {
            for (const [index, tierId] of data.tierIds.entries()) {
                await tx
                    .update(tiers)
                    .set({ order: index })
                    .where(eq(tiers.id, tierId));
            }
        });

        return { ok: true };
    });

export const setTierListStatus = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(
        z.object({
            tierListId: z.number().int().positive(),
            status: z.enum(["in_progress", "validated"]),
        }),
    )
    .handler(async ({ data, context }) => {
        await requireTierListOwner(data.tierListId, context.user.id);
        const { db } = await import("../../db/client");

        await db
            .update(tierLists)
            .set({ status: data.status, updatedAt: new Date() })
            .where(eq(tierLists.id, data.tierListId));

        return { ok: true };
    });

// "Rang" d'un perso pour un membre = index d'ordre de son tier (0 = le plus
// haut). Comparable entre membres meme si chacun a des rangs nommes/colores
// differemment, puisque seul l'ordre compte ici, pas le nom du rang.
export const getEpisodeComparison = createServerFn({ method: "GET" })
    .middleware([authMiddleware])
    .validator(
        z.object({
            sessionId: z.number().int().positive(),
            episodeNumber: z.number().int().min(1),
        }),
    )
    .handler(async ({ data, context }) => {
        await requireSessionMembership(data.sessionId, context.user.id);
        const { db } = await import("../../db/client");

        const memberRows = await db
            .select({ userId: users.id, name: users.name, email: users.email })
            .from(memberships)
            .innerJoin(users, eq(memberships.userId, users.id))
            .where(eq(memberships.sessionId, data.sessionId));

        const unlockedCharacters = await db
            .select({
                id: characters.id,
                name: characters.name,
                imageUrl: characters.imageUrl,
            })
            .from(sessionCharacters)
            .innerJoin(
                characters,
                eq(sessionCharacters.characterId, characters.id),
            )
            .where(
                and(
                    eq(sessionCharacters.sessionId, data.sessionId),
                    lte(
                        sessionCharacters.firstAppearanceEpisode,
                        data.episodeNumber,
                    ),
                ),
            );

        const members = await Promise.all(
            memberRows.map(async (m) => {
                const [tierList] = await db
                    .select()
                    .from(tierLists)
                    .where(
                        and(
                            eq(tierLists.userId, m.userId),
                            eq(tierLists.sessionId, data.sessionId),
                            eq(tierLists.episodeNumber, data.episodeNumber),
                        ),
                    )
                    .limit(1);

                if (!tierList) {
                    return {
                        ...m,
                        status: null as "in_progress" | "validated" | null,
                        tiers: [],
                        rankByCharacterId: {} as Record<number, number>,
                    };
                }

                const tierRows = await db
                    .select()
                    .from(tiers)
                    .where(eq(tiers.tierListId, tierList.id))
                    .orderBy(asc(tiers.order));

                const placementRows = await db
                    .select()
                    .from(placements)
                    .where(eq(placements.tierListId, tierList.id))
                    .orderBy(asc(placements.position));

                const tierById = new Map(tierRows.map((t) => [t.id, t]));
                const tiersWithCharacters = tierRows.map((t) => ({
                    id: t.id,
                    name: t.name,
                    color: t.color,
                    characterIds: [] as number[],
                }));
                const tierIndexById = new Map(
                    tierRows.map((t, i) => [t.id, i]),
                );

                const rankByCharacterId: Record<number, number> = {};
                for (const p of placementRows) {
                    const tier = tierById.get(p.tierId);
                    if (!tier) continue;
                    rankByCharacterId[p.characterId] = tier.order;
                    tiersWithCharacters[
                        tierIndexById.get(p.tierId)!
                    ].characterIds.push(p.characterId);
                }

                return {
                    ...m,
                    status: tierList.status,
                    tiers: tiersWithCharacters,
                    rankByCharacterId,
                };
            }),
        );

        const perCharacterStats = unlockedCharacters
            .map((c) => {
                const ranks = members
                    .map((m) => m.rankByCharacterId[c.id])
                    .filter((r): r is number => r !== undefined);
                if (ranks.length < 2) return null;
                const average =
                    ranks.reduce((sum, r) => sum + r, 0) / ranks.length;
                const spread = Math.max(...ranks) - Math.min(...ranks);
                return {
                    characterId: c.id,
                    name: c.name,
                    ranksCount: ranks.length,
                    average,
                    spread,
                };
            })
            .filter((s): s is NonNullable<typeof s> => s !== null);

        const mostDivisive = perCharacterStats.length
            ? perCharacterStats.reduce((a, b) => (b.spread > a.spread ? b : a))
            : null;
        const mostConsensual = perCharacterStats.length
            ? perCharacterStats.reduce((a, b) => (b.spread < a.spread ? b : a))
            : null;
        const averageSpread = perCharacterStats.length
            ? perCharacterStats.reduce((sum, s) => sum + s.spread, 0) /
              perCharacterStats.length
            : null;

        return {
            members,
            characters: unlockedCharacters,
            stats: {
                mostDivisive,
                mostConsensual,
                averageSpread,
                comparedCount: perCharacterStats.length,
            },
        };
    });
