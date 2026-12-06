import { NextResponse } from "next/server";
import { handle, HttpError, parseId, readJson, str } from "@/lib/api";
import { hashPassword } from "@/lib/crypto";
import { audit, createClientUser, findClientUserByEmail, getClient } from "@/lib/db";
import { env } from "@/lib/env";
import { generatePassword } from "@/lib/password";

type Ctx = { params: Promise<{ id: string }> };

/** Crea un acceso al panel para una persona del cliente. La contraseña se muestra una sola vez. */
export async function POST(request: Request, ctx: Ctx) {
  return handle("admin", async (session) => {
    const id = parseId((await ctx.params).id);
    if (!(await getClient(id))) throw new HttpError("Cliente no encontrado.", 404);

    const email = str((await readJson(request)).email).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError("El correo no es válido.", 400);
    if (email === env("ADMIN_EMAIL").toLowerCase()) throw new HttpError("Ese es tu correo de administrador.", 400);
    if (await findClientUserByEmail(email)) throw new HttpError("Ese correo ya tiene acceso.", 409);

    const password = generatePassword();
    await createClientUser(id, email, hashPassword(password));
    await audit(session.email, id, "crear-acceso", email);
    return NextResponse.json({ email, password }, { status: 201 });
  });
}
