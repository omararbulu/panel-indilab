import { NextResponse } from "next/server";
import { handle, HttpError, parseId } from "@/lib/api";
import { apiKeyFor } from "@/lib/clients";
import { getClient } from "@/lib/db";
import { domainStatus } from "@/lib/setup";

type Ctx = { params: Promise<{ id: string }> };

/** Pide a Purelymail que revise el DNS y devuelve el estado, sin tocar Cloudflare. */
export async function POST(_request: Request, ctx: Ctx) {
  return handle("admin", async () => {
    const id = parseId((await ctx.params).id);
    const client = await getClient(id);
    if (!client) throw new HttpError("Cliente no encontrado.", 404);
    return NextResponse.json({ steps: await domainStatus(client.domain, await apiKeyFor(id)) });
  });
}
