import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "cs_session";
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export interface SessionClaims {
  wallet: string;
  plan: "free" | "pro";
  paidUntil: number | null;
  iat: number;
  exp: number;
}

export function sealSession(claims: SessionClaims, secret: string): string {
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function openSession(token: string, secret: string, now = Date.now()): SessionClaims | null {
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionClaims;
    if (!claims.wallet || claims.exp < now || claims.iat > now + 60_000) return null;
    if (claims.plan === "pro" && (claims.paidUntil == null || claims.paidUntil <= now)) {
      return { ...claims, plan: "free", paidUntil: claims.paidUntil };
    }
    return claims;
  } catch {
    return null;
  }
}

export function freshClaims(wallet: string, paidUntil: number | null, now = Date.now()): SessionClaims {
  const active = paidUntil != null && paidUntil > now;
  return {
    wallet,
    plan: active ? "pro" : "free",
    paidUntil: active ? paidUntil : null,
    iat: now,
    exp: now + SESSION_MS,
  };
}

export function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    if (trimmed.slice(0, eq) === name) return decodeURIComponent(trimmed.slice(eq + 1));
  }
  return null;
}

export function sessionCookie(token: string, request: Request, maxAge = SESSION_MS / 1000): string {
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const secure = proto === "https" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearSessionCookie(request: Request): string {
  return sessionCookie("", request, 0);
}
