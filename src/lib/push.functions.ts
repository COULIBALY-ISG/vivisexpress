import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const registerPushToken = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().min(1).max(64), token: z.string().min(10).max(4096) }).parse(d))
  .handler(async ({ data }) => {
    const { identifyAppSession } = await import("@/lib/auth-session.server");
    const identity = await identifyAppSession(data.code.toUpperCase());
    const owner = identity.role === "admin" ? "ADMIN" : identity.code;
    const { error } = await identity.db.from("push_tokens").upsert({ token: data.token, owner }, { onConflict: "token" });
    if (error) throw new Error("Impossible d'activer les notifications");
    return { ok: true };
  });
