import { createMiddleware } from "@tanstack/react-start";
import { getRequestHeader, getRequestUrl } from "@tanstack/react-start/server";
import { eq } from "drizzle-orm";
import { users } from "../../db/schema";
import { readAuthSession } from "./session";

// Protege les server functions elles-memes (le garde de route _authenticated
// ne protege que l'UI, pas les RPC qui restent appelables directement).
export const authMiddleware = createMiddleware({ type: "function" }).server(
    async ({ next }) => {
        const { db } = await import("../../db/client");

        const session = await readAuthSession();
        const userId = session.data.userId;
        if (!userId) throw new Error("Unauthorized");

        const [user] = await db
            .select()
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);
        if (!user) throw new Error("Unauthorized");

        return next({ context: { user } });
    },
);

// Verifie que les mutations (POST) viennent bien de notre propre origine.
// Compare a l'origine reelle de la requete (pas a une valeur figee en env)
// pour rester correct meme si le port de dev change (ex. 3000 deja pris).
export const originCheckMiddleware = createMiddleware({
    type: "function",
}).server(async ({ next }) => {
    const origin = getRequestHeader("origin");
    const expected = getRequestUrl().origin;
    if (!origin || origin !== expected) {
        throw new Error("Origin check failed");
    }
    return next();
});
