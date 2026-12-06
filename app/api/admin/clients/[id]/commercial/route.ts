import { NextResponse } from "next/server";
import { handle, HttpError, parseId, readJson } from "@/lib/api";
import { parseCommercial } from "@/lib/commercial";
import { audit, getClient, updateCommercial } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

/** Guarda los datos comerciales del cliente: paquete, precios, fechas, contacto y notas. */
export async function POST(request: Request, ctx: Ctx) {
  return handle("admin", async (session) => {
    const id = parseId((await ctx.params).id);
    const client = await getClient(id);
    if (!client) throw new HttpError("Cliente no encontrado.", 404);
    const commercial = parseCommercial(await readJson(request), client);
    await updateCommercial(id, commercial);
    await audit(session.email, id, "editar-datos-comerciales", `${commercial.plan}, renueva ${commercial.renewalDate}`);
    return NextResponse.json({ ok: true });
  });
}
