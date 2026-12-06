import { NextResponse } from "next/server";
import { handle, parseId, readJson } from "@/lib/api";
import { audit, deleteClientUser } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

/** Quita el acceso al panel de una persona del cliente (no toca sus correos). */
export async function POST(request: Request, ctx: Ctx) {
  return handle("admin", async (session) => {
    const id = parseId((await ctx.params).id);
    const userId = parseId(String((await readJson(request)).userId ?? ""));
    await deleteClientUser(id, userId);
    await audit(session.email, id, "quitar-acceso", String(userId));
    return NextResponse.json({ ok: true });
  });
}
