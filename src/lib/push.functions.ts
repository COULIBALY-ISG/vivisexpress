import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const registerPushToken = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().min(1).max(64), token: z.string().min(10).max(4096) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createHash, timingSafeEqual } = await import("node:crypto");
    const expected = process.env["ADMIN_CODE"] ?? "";
    const h = (s: string) => createHash("sha256").update(s).digest();
    let owner: string;
    if (expected && timingSafeEqual(h(data.code), h(expected))) owner = "ADMIN";
    else {
      const c = data.code.toUpperCase();
      const { data: row } = await supabaseAdmin.from("access_codes").select("active").eq("code", c).maybeSingle();
      if (!row?.active) throw new Error("Code invalide");
      owner = c;
    }
    const { error } = await supabaseAdmin.from("push_tokens").upsert({ token: data.token, owner }, { onConflict: "token" });
    if (error) throw new Error("Impossible d'activer les notifications");
    return { ok: true };
  });
