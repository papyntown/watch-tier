import { createServerFn } from "@tanstack/react-start";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { characters, episodes, series } from "../../db/schema";
import { authMiddleware, originCheckMiddleware } from "../auth/middleware";
import { fetchAnimeCharacters, fetchAnimeDetails } from "./import";
import { searchAnimeOnAniList } from "./search";

export const searchAnilistAnime = createServerFn({ method: "GET" })
    .middleware([authMiddleware])
    .validator(z.object({ query: z.string().min(1) }))
    .handler(async ({ data }) => searchAnimeOnAniList(data.query));

export const listImportedSeries = createServerFn({ method: "GET" })
    .middleware([authMiddleware])
    .handler(async () => {
        console.log("go");
        const { db } = await import("../../db/client");

        return db.select().from(series).orderBy(desc(series.createdAt));
    });

export const importAnilistAnime = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .validator(z.object({ anilistId: z.number().int().positive() }))
    .handler(async ({ data }) => {
        const { db } = await import("../../db/client");

        const [existing] = await db
            .select()
            .from(series)
            .where(eq(series.anilistId, data.anilistId))
            .limit(1);
        if (existing) return existing;

        const [anime, importableCharacters] = await Promise.all([
            fetchAnimeDetails(data.anilistId),
            fetchAnimeCharacters(data.anilistId),
        ]);

        return db.transaction(async (tx) => {
            const [createdSeries] = await tx
                .insert(series)
                .values({
                    anilistId: anime.id,
                    title:
                        anime.title.english ??
                        anime.title.romaji ??
                        "Sans titre",
                    posterUrl: anime.coverImage.large,
                    episodeCount: anime.episodes,
                })
                .returning();

            if (anime.episodes) {
                await tx.insert(episodes).values(
                    Array.from({ length: anime.episodes }, (_, i) => ({
                        seriesId: createdSeries.id,
                        number: i + 1,
                    })),
                );
            }

            if (importableCharacters.length > 0) {
                await tx.insert(characters).values(
                    importableCharacters.map((c) => ({
                        seriesId: createdSeries.id,
                        anilistId: c.anilistId,
                        name: c.name,
                        imageUrl: c.imageUrl,
                        role: c.role,
                    })),
                );
            }

            return createdSeries;
        });
    });
