import { NextResponse } from "next/server";
import { handle, HttpError, parseId, readJson } from "@/lib/api";
import { hashPassword } from "@/lib/crypto";
import { audit, setClientUserPassword } from "@/lib/db";
import { generatePassword } from "@/lib/password";

type Ctx = { params: Promise<{ id: string }> };

/** Genera una contraseña nueva para el acceso de un cliente. */
export async function POST(request: Request, ctx: Ctx) {
  return handle("admin", async (session) => {
    const id = parseId((await ctx.params).id);
    const userId = parseId(String((await readJson(request)).userId ?? ""));
    const password = generatePassword();
    if (!(await setClientUserPassword(id, userId, hashPassword(password)))) {
      throw new HttpError("Acceso no encontrado.", 404);
    }
    await audit(session.email, id, "nueva-contraseña-acceso", String(userId));
    return NextResponse.json({ password });
  });
}
