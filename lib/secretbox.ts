import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Locks the Google keys before they go into the database, so a copy of the database alone
// can't be used to read your Gmail or calendar. The lock key lives only in Vercel (TOKEN_KEY).

const PREFIX = "v1:";

function key(secret: string): Buffer {
  return createHash("sha256").update(`dashboard-google-tokens:${secret}`).digest();
}

function secretFromEnv(): string {
  const s = process.env.TOKEN_KEY || process.env.AUTH_SECRET || "";
  if (!s) throw new Error("TOKEN_KEY is missing.");
  return s;
}

export function isSealed(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

export function seal(plain: string, secret = secretFromEnv()): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(secret), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}

/** Returns null if the value wasn't locked by us or was tampered with. */
export function open(sealed: string, secret = secretFromEnv()): string | null {
  if (!isSealed(sealed)) return null;
  try {
    const raw = Buffer.from(sealed.slice(PREFIX.length), "base64");
    const d = createDecipheriv("aes-256-gcm", key(secret), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
