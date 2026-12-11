import { createHmac, timingSafeEqual } from "node:crypto";

// The shared secret Furrow's runner sends on every control call. Locally it has a fixed dev value.
export function worldSecret(): string {
  const s = process.env.FURROW_WORLD_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("FURROW_WORLD_SECRET is not set");
  return "dev-world-secret";
}

export function baseUrl(): string {
  return (process.env.WORLD_URL || `http://localhost:${process.env.PORT || 3043}`).replace(/\/+$/, "");
}

// A login link opens the app's screens on one copy (browser mode). The token is tied to the copy and the secret.
export const loginToken = (copyId: string) => createHmac("sha256", worldSecret()).update(`login:${copyId}`).digest("base64url");

export function checkLoginToken(copyId: string, token: string): boolean {
  const a = Buffer.from(token);
  const b = Buffer.from(loginToken(copyId));
  return a.length === b.length && timingSafeEqual(a, b);
}

export const loginUrl = (copyId: string) => `${baseUrl()}/open?copy=${encodeURIComponent(copyId)}&token=${loginToken(copyId)}`;
