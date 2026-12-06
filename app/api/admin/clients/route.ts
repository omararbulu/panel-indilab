import { NextResponse } from "next/server";
import { handle, HttpError, readJson, str } from "@/lib/api";
import { normalizeDomain, normalizeProtected } from "@/lib/clients";
import { parseCommercial } from "@/lib/commercial";
import { encrypt } from "@/lib/crypto";
import { audit, createClient, listClients } from "@/lib/db";
import { purelymail } from "@/lib/purelymail";

/** Crea un cliente nuevo. Primero comprueba que la API key de Purelymail funcione. */
export async function POST(request: Request) {
  return handle("admin", async (session) => {
    const body = await readJson(request);
    const name = str(body.name);
    const domain = normalizeDomain(str(body.domain));
    const apiKey = str(body.apiKey);
    const maxMailboxes = Number.parseInt(String(body.maxMailboxes ?? "5"), 10);

    if (!name) throw new HttpError("Falta el nombre del cliente.", 400);
    if (!domain) throw new HttpError("El dominio no es válido. Ejemplo: empresa.com", 400);
    if (!apiKey) throw new HttpError("Falta la API key de Purelymail.", 400);
    if (!Number.isFinite(maxMailboxes) || maxMailboxes < 1 || maxMailboxes > 200) {
      throw new HttpError("El tope de correos debe estar entre 1 y 200.", 400);
    }
    const commercial = parseCommercial(body);
    if ((await listClients()).some((c) => c.domain === domain)) {
      throw new HttpError("Ese dominio ya está registrado.", 409);
    }

    // Comprobación de la API key antes de guardarla
    try {
      await purelymail(apiKey).getOwnershipCode();
    } catch {
      throw new HttpError("La API key de Purelymail no funciona. Revísala y vuelve a pegarla.", 400);
    }

    const id = await createClient({
      name,
      domain,
      pmKeyEnc: encrypt(apiKey),
      maxMailboxes,
      protectedMailboxes: normalizeProtected(str(body.protectedMailboxes), domain),
      ...commercial,
    });
    await audit(session.email, id, "crear-cliente", domain);
    return NextResponse.json({ id }, { status: 201 });
  });
}
