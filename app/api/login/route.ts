import { NextResponse } from "next/server";
import { verifyPassword } from "@/lib/crypto";
import { audit, findClientUserByEmail } from "@/lib/db";
import { env } from "@/lib/env";
import { createSessionCookie, sameSecret } from "@/lib/session";

// Freno contra intentos repetidos (vive en memoria de cada instancia).
const attempts = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const entry = attempts.get(ip);
  if (entry && entry.count >= MAX_ATTEMPTS && entry.until > now) {
    return NextResponse.json({ error: "Demasiados intentos. Espera 15 minutos." }, { status: 429 });
  }
  const fail = () => {
    const count = entry && entry.until > now ? entry.count + 1 : 1;
    attempts.set(ip, { count, until: now + LOCK_MS });
    return NextResponse.json({ error: "Correo o contraseña incorrectos." }, { status: 401 });
  };

  const body = (await request.json().catch(() => ({}))) as { email?: unknown; password?: unknown };
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return fail();

  // Administrador
  if (email === env("ADMIN_EMAIL").toLowerCase()) {
    if (!sameSecret(password, env("ADMIN_PASSWORD"))) return fail();
    attempts.delete(ip);
    const cookie = createSessionCookie({ role: "admin", email });
    const res = NextResponse.json({ redirect: "/admin" });
    res.cookies.set(cookie.name, cookie.value, cookie.options);
    return res;
  }

  // Cliente
  const user = await findClientUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) return fail();
  attempts.delete(ip);
  await audit(email, user.client_id, "ingreso");
  const cookie = createSessionCookie({ role: "client", email, clientId: user.client_id, userId: user.id });
  const res = NextResponse.json({ redirect: "/correos" });
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}
