import { timingSafeEqual } from "node:crypto";

/** Checks "Authorization: Bearer <key>" against an environment variable, safely. */
export function bearerOk(req: Request, envName: string): boolean {
  const expected = process.env[envName] ?? "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

export const unauthorized = () => Response.json({ error: "Not allowed" }, { status: 401 });
