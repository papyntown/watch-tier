import { createServerFn } from "@tanstack/react-start";
import { getRequestIP } from "@tanstack/react-start/server";
import { and, eq } from "drizzle-orm";
import crypto from "node:crypto";
import { z } from "zod";
import {
    characters,
    memberships,
    series,
    sessionCharacters,
    sessions,
    users,
} from "../../db/schema";
import { authMiddleware, originCheckMiddleware } from "../auth/middleware";
import { checkRateLimit } from "../auth/rate-limit";
import { getAuthSession } from "../auth/session";

function generateInviteCode() {
    return crypto.randomBytes(6).toString("base64url");
}

export async function requireSessionMembership(
    sessionId: number,
    userId: number,
) {
    const { db } = await import("../../db/client");

    const [membership] = await db
        .select()
        .from(memberships)
        .where(
            and(
                eq(memberships.sessionId, sessionId),
                eq(memberships.userId, userId),
            ),
        )
        .limit(1);
    if (!membership) throw new Error("Acces refuse.");
    return membership;
}

async function requireSessionCreator(sessionId: number, userId: number) {
    const membership = await requireSessionMembership(sessionId, userId);
    if (membership.role !== "creator")
        throw new Error("Reserve au createur de la session.");
    return membership;
}

export const createSession = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(
        z.object({
            seriesId: z.number().int().positive(),
            name: z.string().min(1).max(100),
        }),
    )
    .handler(async ({ data, context }) => {
        if (context.user.isGuest)
            throw new Error("Reserve aux comptes connectes.");
        const { db } = await import("../../db/client");

        return db.transaction(async (tx) => {
            const [createdSession] = await tx
                .insert(sessions)
                .values({
                    seriesId: data.seriesId,
                    creatorId: context.user.id,
                    name: data.name,
                    inviteCode: generateInviteCode(),
                })
                .returning();

            await tx.insert(memberships).values({
                sessionId: createdSession.id,
                userId: context.user.id,
                role: "creator",
            });

            // Amorce session_characters pour tous les persos deja importes de
            // cette serie, firstAppearanceEpisode = 1 par defaut (Etape 5).
            const seriesCharacters = await tx
                .select({ id: characters.id })
                .from(characters)
                .where(eq(characters.seriesId, data.seriesId));

            if (seriesCharacters.length > 0) {
                await tx.insert(sessionCharacters).values(
                    seriesCharacters.map((c) => ({
                        sessionId: createdSession.id,
                        characterId: c.id,
                        firstAppearanceEpisode: 1,
                    })),
                );
            }

            return createdSession;
        });
    });

async function joinUserToSession(inviteCode: string, userId: number) {
    const { db } = await import("../../db/client");

    const [session] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.inviteCode, inviteCode))
        .limit(1);
    if (!session) throw new Error("Code invalide.");

    const [existingMembership] = await db
        .select()
        .from(memberships)
        .where(
            and(
                eq(memberships.sessionId, session.id),
                eq(memberships.userId, userId),
            ),
        )
        .limit(1);

    if (!existingMembership) {
        await db
            .insert(memberships)
            .values({ sessionId: session.id, userId, role: "member" });
    }

    return session;
}

// Pas de originCheckMiddleware ici : cette fonction est aussi appelee
// depuis le beforeLoad (SSR) de /join/$code, un appel serveur-vers-serveur
// sans header Origin (meme raison que verifyMagicLink en Etape 2). La
// possession du code fait office d'autorisation, comme un lien magique.
export const joinSessionByCode = createServerFn({ method: "POST" })
    .middleware([authMiddleware])
    .validator(z.object({ inviteCode: z.string().min(1) }))
    .handler(async ({ data, context }) =>
        joinUserToSession(data.inviteCode, context.user.id),
    );

// Cree un compte "invite" minimal (pseudo, pas d'email/mot de passe) et le
// fait rejoindre la session dans la foulee, pour les personnes qui n'ont
// pas de compte TierWatch. Pas d'authMiddleware ici : c'est justement ce
// qui cree la premiere session cookie de cet invite.
export const joinSessionAsGuest = createServerFn({ method: "POST" })
    .middleware([originCheckMiddleware])
    .validator(
        z.object({
            inviteCode: z.string().min(1),
            name: z.string().min(1).max(50),
        }),
    )
    .handler(async ({ data }) => {
        const ip = getRequestIP() ?? "unknown";
        if (!checkRateLimit(`guest-join:${ip}`, 10, 5 * 60 * 1000)) {
            throw new Error(
                "Trop de tentatives, reessaie dans quelques minutes.",
            );
        }
        const { db } = await import("../../db/client");

        const [guest] = await db
            .insert(users)
            .values({ name: data.name, isGuest: true })
            .returning();
        const session = await joinUserToSession(data.inviteCode, guest.id);

        const authSession = await getAuthSession();
        await authSession.update({ userId: guest.id });

        return session;
    });

export const listMySessions = createServerFn({ method: "GET" })
    .middleware([authMiddleware])
    .handler(async ({ context }) => {
        const { db } = await import("../../db/client");

        return db
            .select({
                id: sessions.id,
                name: sessions.name,
                inviteCode: sessions.inviteCode,
                role: memberships.role,
                seriesTitle: series.title,
                seriesPoster: series.posterUrl,
            })
            .from(memberships)
            .innerJoin(sessions, eq(memberships.sessionId, sessions.id))
            .innerJoin(series, eq(sessions.seriesId, series.id))
            .where(eq(memberships.userId, context.user.id));
    });

export const getSessionDetail = createServerFn({ method: "GET" })
    .middleware([authMiddleware])
    .validator(z.object({ sessionId: z.number().int().positive() }))
    .handler(async ({ data, context }) => {
        const { db } = await import("../../db/client");

        const [session] = await db
            .select()
            .from(sessions)
            .where(eq(sessions.id, data.sessionId))
            .limit(1);
        if (!session) throw new Error("Session introuvable.");

        await requireSessionMembership(session.id, context.user.id);

        const [seriesRow] = await db
            .select()
            .from(series)
            .where(eq(series.id, session.seriesId))
            .limit(1);

        const members = await db
            .select({
                userId: users.id,
                email: users.email,
                name: users.name,
                role: memberships.role,
                joinedAt: memberships.joinedAt,
            })
            .from(memberships)
            .innerJoin(users, eq(memberships.userId, users.id))
            .where(eq(memberships.sessionId, session.id));

        return { session, series: seriesRow, members };
    });

export const getSessionCharacters = createServerFn({ method: "GET" })
    .middleware([authMiddleware])
    .validator(z.object({ sessionId: z.number().int().positive() }))
    .handler(async ({ data, context }) => {
        const { db } = await import("../../db/client");

        await requireSessionCreator(data.sessionId, context.user.id);

        const [session] = await db
            .select()
            .from(sessions)
            .where(eq(sessions.id, data.sessionId))
            .limit(1);
        if (!session) throw new Error("Session introuvable.");

        const rows = await db
            .select({
                characterId: characters.id,
                name: characters.name,
                imageUrl: characters.imageUrl,
                role: characters.role,
                firstAppearanceEpisode:
                    sessionCharacters.firstAppearanceEpisode,
                addedManually: sessionCharacters.addedManually,
            })
            .from(sessionCharacters)
            .innerJoin(
                characters,
                eq(sessionCharacters.characterId, characters.id),
            )
            .where(eq(sessionCharacters.sessionId, data.sessionId))
            .orderBy(sessionCharacters.firstAppearanceEpisode, characters.name);

        return { session, characters: rows };
    });

export const updateCharacterEpisode = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(
        z.object({
            sessionId: z.number().int().positive(),
            characterId: z.number().int().positive(),
            firstAppearanceEpisode: z.number().int().min(1),
        }),
    )
    .handler(async ({ data, context }) => {
        const { db } = await import("../../db/client");

        await requireSessionCreator(data.sessionId, context.user.id);

        await db
            .insert(sessionCharacters)
            .values({
                sessionId: data.sessionId,
                characterId: data.characterId,
                firstAppearanceEpisode: data.firstAppearanceEpisode,
            })
            .onConflictDoUpdate({
                target: [
                    sessionCharacters.sessionId,
                    sessionCharacters.characterId,
                ],
                set: { firstAppearanceEpisode: data.firstAppearanceEpisode },
            });

        return { ok: true };
    });

export const addManualCharacter = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(
        z.object({
            sessionId: z.number().int().positive(),
            name: z.string().min(1).max(100),
            imageUrl: z.union([z.string().url(), z.literal("")]).optional(),
            firstAppearanceEpisode: z.number().int().min(1),
        }),
    )
    .handler(async ({ data, context }) => {
        await requireSessionCreator(data.sessionId, context.user.id);

        const [session] = await db
            .select()
            .from(sessions)
            .where(eq(sessions.id, data.sessionId))
            .limit(1);
        if (!session) throw new Error("Session introuvable.");

        return db.transaction(async (tx) => {
            const [character] = await tx
                .insert(characters)
                .values({
                    seriesId: session.seriesId,
                    name: data.name,
                    imageUrl: data.imageUrl || null,
                })
                .returning();

            await tx.insert(sessionCharacters).values({
                sessionId: data.sessionId,
                characterId: character.id,
                firstAppearanceEpisode: data.firstAppearanceEpisode,
                addedManually: true,
            });

            return character;
        });
    });
