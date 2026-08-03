import { and, eq, gt, isNull } from "drizzle-orm";
import crypto from "node:crypto";
import { magicLinkTokens, users } from "../../db/schema";

const TOKEN_TTL_MS = 15 * 60 * 1000;

function hashToken(token: string) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createMagicLinkToken(email: string) {
    const token = crypto.randomBytes(32).toString("base64url");
    await db.insert(magicLinkTokens).values({
        email,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
    });
    return token;
}

export function sendMagicLinkEmail(email: string, link: string) {
    // ponytail: stand-in pour un vrai envoi d'email (Resend/SMTP), ou a
    // supprimer entierement si Better Auth gere ses propres emails plus tard.
    console.log(`[magic-link] ${email} -> ${link}`);
}

// Renvoie l'utilisateur (cree si besoin) si le token est valide et non
// consomme, sinon null. Marque le token consomme atomiquement.
export async function consumeMagicLinkToken(token: string) {
    const tokenHash = hashToken(token);
    const { db } = await import("../../db/client");

    const [row] = await db
        .select()
        .from(magicLinkTokens)
        .where(
            and(
                eq(magicLinkTokens.tokenHash, tokenHash),
                isNull(magicLinkTokens.consumedAt),
                gt(magicLinkTokens.expiresAt, new Date()),
            ),
        )
        .limit(1);
    if (!row) return null;

    await db
        .update(magicLinkTokens)
        .set({ consumedAt: new Date() })
        .where(eq(magicLinkTokens.id, row.id));

    const [existing] = await db
        .select()
        .from(users)
        .where(eq(users.email, row.email))
        .limit(1);
    if (existing) return existing;

    const [created] = await db
        .insert(users)
        .values({ email: row.email })
        .returning();
    return created;
}
