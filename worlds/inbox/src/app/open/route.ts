import { NextResponse } from "next/server";
import { checkLoginToken } from "@/lib/config";
import { COPY_COOKIE } from "@/lib/session";

// The login link Furrow hands to browser-mode agents: opens the screens on one copy. The redirect is relative,
// so the browser stays on the same host the cookie was set for.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const copy = url.searchParams.get("copy") ?? "";
  const token = url.searchParams.get("token") ?? "";
  if (!checkLoginToken(copy, token)) return new NextResponse("This link doesn't work.", { status: 403 });
  const res = new NextResponse(null, { status: 303, headers: { Location: "/" } });
  res.cookies.set(COPY_COOKIE, `${copy}.${token}`, { httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}
