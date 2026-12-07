import { createHash, timingSafeEqual } from "node:crypto";

export async function authenticatePushCronRequest(request: Request): Promise<Response | null> {
  const currentSecret = process.env["PUSH_CRON_SECRET"];
  const previousSecret = process.env["PUSH_CRON_SECRET_PREVIOUS"];

  if (!currentSecret) return new Response("Server configuration error", { status: 500 });

  const match = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "");
  const token = match?.[1];
  if (!token) return new Response("Unauthorized", { status: 401 });

  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  const provided = digest(token);
  const currentMatches = timingSafeEqual(provided, digest(currentSecret));
  const previousMatches = timingSafeEqual(provided, digest(previousSecret ?? currentSecret));

  if (!currentMatches && !previousMatches) return new Response("Unauthorized", { status: 401 });
  return null;
}
