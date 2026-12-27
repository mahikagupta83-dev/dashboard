import { createHash, timingSafeEqual } from "node:crypto";

const fingerprint = (s: string) => createHash("sha256").update(s).digest();

/** Checks "Authorization: Bearer <key>" against an environment variable, safely. */
export function bearerOk(req: Request, envName: string): boolean {
  const expected = process.env[envName] ?? "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected) return false;
  // Comparing fingerprints of a fixed length means odd characters can't cause an error, and nothing about the key's length shows.
  return timingSafeEqual(fingerprint(got), fingerprint(expected));
}

export const unauthorized = () => Response.json({ error: "Not allowed" }, { status: 401 });
