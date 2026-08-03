import { createServerFn } from "@tanstack/react-start";
import { getRequestIP, getRequestUrl } from "@tanstack/react-start/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { users } from "../../db/schema";
import {
    consumeMagicLinkToken,
    createMagicLinkToken,
    sendMagicLinkEmail,
} from "./magic-link";
import { authMiddleware, originCheckMiddleware } from "./middleware";
import { checkRateLimit } from "./rate-limit";
import { clearAuthSession, getAuthSession, readAuthSession } from "./session";

export const requestMagicLink = createServerFn({ method: "POST" })
    .middleware([originCheckMiddleware])
    .validator(z.object({ email: z.string().email() }))
    .handler(async ({ data }) => {
        const ip = getRequestIP() ?? "unknown";
        if (!checkRateLimit(`magic-link:${ip}`, 5, 5 * 60 * 1000)) {
            throw new Error(
                "Trop de tentatives, reessaie dans quelques minutes.",
            );
        }

        const token = await createMagicLinkToken(data.email);
        const origin = process.env.APP_ORIGIN ?? getRequestUrl().origin;
        sendMagicLinkEmail(data.email, `${origin}/auth/verify?token=${token}`);

        // Meme reponse qu'un compte existe deja ou non derriere cet email.
        return { ok: true };
    });

export const verifyMagicLink = createServerFn({ method: "GET" })
    .validator(z.object({ token: z.string().min(1) }))
    .handler(async ({ data }) => {
        const user = await consumeMagicLinkToken(data.token);
        if (!user) return { ok: false as const };

        const session = await getAuthSession();
        await session.update({ userId: user.id });
        return { ok: true as const };
    });

export const getCurrentUser = createServerFn({ method: "GET" }).handler(
    async () => {
        const session = await readAuthSession();
        const { db } = await import("../../db/client");

        const userId = session.data.userId;
        if (!userId) return null;

        const [user] = await db
            .select()
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);
        return user ?? null;
    },
);

export const logout = createServerFn({ method: "POST" })
    .middleware([authMiddleware, originCheckMiddleware])
    .handler(async () => {
        await clearAuthSession();
        return { ok: true };
    });
