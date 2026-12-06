import { NextResponse } from "next/server";
import { verifyPassword } from "@/lib/crypto";
import {
  audit,
  clearLoginAttempts,
  findClientUserByEmail,
  isLoginLocked,
  registerFailedLogin,
} from "@/lib/db";
import { env } from "@/lib/env";
import { createSessionCookie, sameSecret } from "@/lib/session";

// El freno se guarda en la base de datos, así vale para todas las instancias de Vercel.
// Se cuenta por IP y por correo: 5 intentos fallidos bloquean 15 minutos.

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const body = (await request.json().catch(() => ({}))) as { email?: unknown; password?: unknown };
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  const password = typeof body.password === "string" ? body.password : "";

  const ipKey = `ip:${ip}`;
  const emailKey = `email:${email}`;
  if ((await isLoginLocked(ipKey)) || (email && (await isLoginLocked(emailKey)))) {
    return NextResponse.json({ error: "Demasiados intentos. Espera 15 minutos." }, { status: 429 });
  }

  const fail = async () => {
    await registerFailedLogin(ipKey);
    if (email) await registerFailedLogin(emailKey);
    return NextResponse.json({ error: "Correo o contraseña incorrectos." }, { status: 401 });
  };
  const succeed = async () => {
    await clearLoginAttempts(ipKey);
    await clearLoginAttempts(emailKey);
  };

  if (!email || !password) return fail();

  // Administrador
  if (email === env("ADMIN_EMAIL").toLowerCase()) {
    if (!sameSecret(password, env("ADMIN_PASSWORD"))) {
      await audit(email, null, "ingreso-fallido-admin", ip);
      return fail();
    }
    await succeed();
    await audit(email, null, "ingreso-admin", ip);
    const cookie = createSessionCookie({ role: "admin", email });
    const res = NextResponse.json({ redirect: "/admin" });
    res.cookies.set(cookie.name, cookie.value, cookie.options);
    return res;
  }

  // Cliente
  const user = await findClientUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) return fail();
  await succeed();
  await audit(email, user.client_id, "ingreso");
  const cookie = createSessionCookie({ role: "client", email, clientId: user.client_id, userId: user.id });
  const res = NextResponse.json({ redirect: "/correos" });
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}
