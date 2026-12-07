import { clientIp, type Plan } from "../rateLimit";
import { sessionSecret } from "./config";
import { openSession, readCookie, SESSION_COOKIE } from "./session";

export function requestActor(request: Request): { id: string; plan: Plan; wallet: string | null } {
  const secret = sessionSecret();
  const ip = `ip:${clientIp(request)}`;
  if (!secret) return { id: ip, plan: "anon", wallet: null };
  const raw = readCookie(request, SESSION_COOKIE);
  if (!raw) return { id: ip, plan: "anon", wallet: null };
  const claims = openSession(raw, secret);
  if (!claims) return { id: ip, plan: "anon", wallet: null };
  return { id: `w:${claims.wallet}`, plan: claims.plan, wallet: claims.wallet };
}

export function requestOrigin(request: Request): { domain: string; origin: string } {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return { domain: host.split(":")[0], origin: `${proto}://${host}` };
}
