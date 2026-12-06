import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "./env";

export const SESSION_COOKIE = "indilab_session";
const SESSION_HOURS = 12;

export type Session =
  | { role: "admin"; email: string; exp: number }
  | { role: "client"; email: string; clientId: number; userId: number; exp: number };

type NewSession =
  | { role: "admin"; email: string }
  | { role: "client"; email: string; clientId: number; userId: number };

function secret(): string {
  const value = env("SESSION_SECRET");
  if (value.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
  return value;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Compara dos textos sin filtrar información por el tiempo de respuesta. */
export function sameSecret(input: string, expected: string): boolean {
  return safeEqual(sign(`cmp:${input}`), sign(`cmp:${expected}`));
}

export function createSessionCookie(data: NewSession) {
  const maxAge = SESSION_HOURS * 60 * 60;
  const session = { ...data, exp: Math.floor(Date.now() / 1000) + maxAge };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return {
    name: SESSION_COOKIE,
    value: `${payload}.${sign(payload)}`,
    options: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict" as const,
      path: "/",
      maxAge,
    },
  };
}

function parse(value: string | undefined): Session | null {
  if (!value) return null;
  const [payload, signature] = value.split(".");
  if (!payload || !signature || !safeEqual(signature, sign(payload))) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (!session.exp || session.exp < Math.floor(Date.now() / 1000)) return null;
    return session;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return parse(store.get(SESSION_COOKIE)?.value);
}

/** Para páginas: exige sesión de administrador o manda al login. */
export async function requireAdminPage(): Promise<Session & { role: "admin" }> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/correos");
  return session;
}
