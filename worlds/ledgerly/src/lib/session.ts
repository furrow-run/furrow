import "server-only";
import { cookies } from "next/headers";
import { checkLoginToken } from "./config";
import { store } from "./store";
import type { Ledger } from "../world/model";

// Which copy the screens show: set by the login link (/open), kept in a cookie.
export const COPY_COOKIE = "ledgerly_copy";

export async function currentCopy(): Promise<{ id: string; data: Ledger } | null> {
  const raw = (await cookies()).get(COPY_COOKIE)?.value ?? "";
  const [id, token] = raw.split(".");
  if (!id || !token || !checkLoginToken(id, token)) return null;
  const row = await store.get(id);
  return row ? { id, data: row.data } : null;
}
