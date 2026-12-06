import "server-only";
import { createRecord, deleteRecord, findZone, listRecords, type DnsRecord } from "./cloudflare";
import { purelymail, PurelymailError } from "./purelymail";

export type StepStatus = "ok" | "creado" | "pendiente" | "conflicto" | "error";
export type Step = { label: string; status: StepStatus; detail?: string };

type Desired = {
  label: string;
  kind: "ownership" | "mx" | "spf" | "cname" | "srv";
  record: DnsRecord;
};

const PROOF_PREFIX = "purelymail_ownership_proof=";

/** La API devuelve el código ya con el prefijo; se agrega solo si no viene. */
function proofValue(code: string): string {
  const c = code.trim();
  return c.startsWith(PROOF_PREFIX) ? c : `${PROOF_PREFIX}${c}`;
}

/** Registro de verificación con el prefijo duplicado (lo creaba una versión anterior del panel). */
function isBrokenProof(r: DnsRecord, domain: string): boolean {
  return r.type === "TXT" && norm(r.name) === domain && norm(r.content).startsWith(PROOF_PREFIX + PROOF_PREFIX);
}

// Registros que pide Purelymail para un dominio propio.
function desiredRecords(domain: string, proof: string): Desired[] {
  const cname = (label: string, host: string, target: string): Desired => ({
    label,
    kind: "cname",
    record: { type: "CNAME", name: `${host}.${domain}`, content: target, proxied: false },
  });
  return [
    {
      label: "Verificación de propiedad (TXT)",
      kind: "ownership",
      record: { type: "TXT", name: domain, content: proof },
    },
    {
      label: "Recepción de correo (MX)",
      kind: "mx",
      record: { type: "MX", name: domain, content: "mailserver.purelymail.com", priority: 50 },
    },
    {
      label: "Autorización de envío (SPF)",
      kind: "spf",
      record: { type: "TXT", name: domain, content: "v=spf1 include:_spf.purelymail.com ~all" },
    },
    cname("Firma DKIM 1", "purelymail1._domainkey", "key1.dkimroot.purelymail.com"),
    cname("Firma DKIM 2", "purelymail2._domainkey", "key2.dkimroot.purelymail.com"),
    cname("Firma DKIM 3", "purelymail3._domainkey", "key3.dkimroot.purelymail.com"),
    cname("Política DMARC", "_dmarc", "dmarcroot.purelymail.com"),
    cname("Configuración automática (Thunderbird)", "autoconfig", "autoconfig.purelymail.com"),
    {
      label: "Configuración automática (Outlook, SRV)",
      kind: "srv",
      record: {
        type: "SRV",
        name: `_autodiscover._tcp.${domain}`,
        data: { priority: 0, weight: 0, port: 443, target: "autodiscover.purelymail.com" },
      },
    },
  ];
}

function norm(value: string | undefined): string {
  return (value ?? "").trim().replace(/^"|"$/g, "").replace(/\.$/, "").toLowerCase();
}

/**
 * Registros del reenvío de correo gratuito que Namecheap activa en todo dominio nuevo.
 * Cloudflare los copia al agregar el dominio. Con el DNS en Cloudflare ya no reenvían nada,
 * así que se pueden quitar sin afectar ningún correo real.
 */
function isNamecheapForwarding(r: DnsRecord, domain: string): boolean {
  if (norm(r.name) !== domain) return false;
  if (r.type === "MX") return /^eforward\d+\.registrar-servers\.com$/.test(norm(r.content));
  if (r.type === "TXT") return norm(r.content) === "v=spf1 include:spf.efwd.registrar-servers.com ~all";
  return false;
}

/** Decide qué hacer con un registro: ya existe, se crea o choca con algo que hay. */
function plan(want: Desired, existing: DnsRecord[]): { action: "exists" | "create" | "conflict"; detail?: string } {
  const name = norm(want.record.name);
  const atName = existing.filter((r) => norm(r.name) === name);

  switch (want.kind) {
    case "ownership": {
      const proofs = atName.filter((r) => r.type === "TXT" && norm(r.content).startsWith("purelymail_ownership_proof="));
      if (proofs.some((r) => norm(r.content) === norm(want.record.content))) return { action: "exists" };
      if (proofs.length) return { action: "conflict", detail: "Hay otro código de verificación de Purelymail. Bórralo en Cloudflare y vuelve a intentar." };
      return { action: "create" };
    }
    case "mx": {
      const mx = atName.filter((r) => r.type === "MX");
      if (mx.some((r) => norm(r.content) === "mailserver.purelymail.com")) {
        const others = mx.filter((r) => norm(r.content) !== "mailserver.purelymail.com");
        return others.length
          ? { action: "conflict", detail: `Además hay otro MX (${others.map((r) => r.content).join(", ")}). Bórralo para que todo el correo llegue a Purelymail.` }
          : { action: "exists" };
      }
      if (mx.length) {
        return {
          action: "conflict",
          detail: `El dominio ya recibe correo en ${mx.map((r) => r.content).join(", ")}. No lo toqué: si el cliente usaba otro correo, primero migra sus buzones.`,
        };
      }
      return { action: "create" };
    }
    case "spf": {
      const spf = atName.filter((r) => r.type === "TXT" && norm(r.content).startsWith("v=spf1"));
      if (spf.some((r) => norm(r.content).includes("include:_spf.purelymail.com"))) return { action: "exists" };
      if (spf.length) {
        return { action: "conflict", detail: `Ya hay un SPF ("${spf[0].content}"). Hay que agregarle include:_spf.purelymail.com a mano; no puede haber dos.` };
      }
      return { action: "create" };
    }
    case "cname": {
      if (atName.some((r) => r.type === "CNAME" && norm(r.content) === norm(want.record.content))) return { action: "exists" };
      if (atName.length) return { action: "conflict", detail: `Ya hay otro registro en ${want.record.name}. Revísalo en Cloudflare.` };
      return { action: "create" };
    }
    case "srv": {
      const srv = atName.filter((r) => r.type === "SRV");
      const target = norm(want.record.data?.target);
      if (srv.some((r) => norm(r.data?.target) === target || norm(r.content).endsWith(target))) return { action: "exists" };
      if (srv.length) return { action: "conflict", detail: "Ya hay otro registro SRV de autodiscover. Revísalo en Cloudflare." };
      return { action: "create" };
    }
  }
}

/**
 * Alta completa del dominio: crea en Cloudflare los registros que falten,
 * agrega el dominio en Purelymail y pide la verificación del DNS.
 * Se puede repetir sin riesgo: no duplica ni reemplaza registros existentes.
 */
export async function setupDomain(domain: string, apiKey: string): Promise<Step[]> {
  const steps: Step[] = [];
  const pm = purelymail(apiKey);

  // 1. Cloudflare
  const zone = await findZone(domain);
  if (!zone) {
    return [{ label: "Dominio en Cloudflare", status: "error", detail: "No encontré el dominio en tu cuenta de Cloudflare. Agrégalo allí primero." }];
  }
  steps.push(
    zone.status === "active"
      ? { label: "Dominio en Cloudflare", status: "ok", detail: "Activo" }
      : { label: "Dominio en Cloudflare", status: "pendiente", detail: `Estado: ${zone.status}. Falta que Namecheap apunte a los servidores de Cloudflare.` },
  );

  // 2. Registros DNS
  const proof = proofValue(await pm.getOwnershipCode());
  let existing = await listRecords(zone.id);

  // Corrección del registro de verificación con el prefijo duplicado.
  const broken = existing.filter((r) => isBrokenProof(r, domain));
  if (broken.length) {
    try {
      for (const r of broken) if (r.id) await deleteRecord(zone.id, r.id);
      existing = existing.filter((r) => !broken.includes(r));
      steps.push({ label: "Registro de verificación anterior", status: "ok", detail: "Quité el registro mal escrito" });
    } catch (err) {
      steps.push({ label: "Registro de verificación anterior", status: "error", detail: (err as Error).message });
    }
  }

  // Limpieza de los registros de reenvío que Namecheap pone por defecto.
  // Solo si son el único MX: si hubiera otro proveedor de correo, no se toca nada.
  const leftovers = existing.filter((r) => isNamecheapForwarding(r, domain));
  const otherMx = existing.filter(
    (r) => r.type === "MX" && norm(r.name) === domain && !isNamecheapForwarding(r, domain) &&
      norm(r.content) !== "mailserver.purelymail.com",
  );
  if (leftovers.length && !otherMx.length) {
    const removed: string[] = [];
    try {
      for (const r of leftovers) {
        if (r.id) await deleteRecord(zone.id, r.id);
        removed.push(r.id ?? "");
      }
      steps.push({
        label: "Reenvío de correo de Namecheap",
        status: "ok",
        detail: `Quité ${leftovers.length} registros que Namecheap pone por defecto`,
      });
    } catch (err) {
      steps.push({ label: "Reenvío de correo de Namecheap", status: "error", detail: (err as Error).message });
    }
    existing = existing.filter((r) => !removed.includes(r.id ?? ""));
  }

  for (const want of desiredRecords(domain, proof)) {
    const decision = plan(want, existing);
    if (decision.action === "exists") {
      steps.push({ label: want.label, status: "ok", detail: "Ya estaba" });
    } else if (decision.action === "conflict") {
      steps.push({ label: want.label, status: "conflicto", detail: decision.detail });
    } else {
      try {
        const created = await createRecord(zone.id, want.record);
        existing.push(created);
        steps.push({ label: want.label, status: "creado" });
      } catch (err) {
        steps.push({ label: want.label, status: "error", detail: (err as Error).message });
      }
    }
  }

  // 3. Purelymail
  let domains = await pm.listDomains();
  if (!domains.some((d) => d.name.toLowerCase() === domain)) {
    try {
      await pm.addDomain(domain);
      steps.push({ label: "Dominio agregado en Purelymail", status: "creado" });
    } catch (err) {
      const msg = err instanceof PurelymailError ? err.message : (err as Error).message;
      steps.push({
        label: "Dominio agregado en Purelymail",
        status: "pendiente",
        detail: `Purelymail todavía no ve la verificación (${msg}). Espera unos minutos y presiona Configurar de nuevo.`,
      });
      return steps;
    }
  } else {
    steps.push({ label: "Dominio agregado en Purelymail", status: "ok", detail: "Ya estaba" });
  }

  // 4. Verificación del DNS en Purelymail
  try {
    await pm.recheckDns(domain);
  } catch {
    /* si falla la re-verificación, igual se muestra el último estado conocido */
  }
  domains = await pm.listDomains();
  const info = domains.find((d) => d.name.toLowerCase() === domain);
  if (info) steps.push(...dnsSummarySteps(info.dnsSummary));
  return steps;
}

export function dnsSummarySteps(s: { passesMx: boolean; passesSpf: boolean; passesDkim: boolean; passesDmarc: boolean }): Step[] {
  const row = (label: string, ok: boolean): Step =>
    ok ? { label, status: "ok" } : { label, status: "pendiente", detail: "Aún no verifica; puede tardar unos minutos." };
  return [
    row("Purelymail verifica MX", s.passesMx),
    row("Purelymail verifica SPF", s.passesSpf),
    row("Purelymail verifica DKIM", s.passesDkim),
    row("Purelymail verifica DMARC", s.passesDmarc),
  ];
}

/** Solo consulta el estado en Purelymail, sin tocar el DNS. */
export async function domainStatus(domain: string, apiKey: string): Promise<Step[]> {
  const pm = purelymail(apiKey);
  try {
    await pm.recheckDns(domain);
  } catch {
    /* el dominio puede no estar agregado todavía */
  }
  const info = (await pm.listDomains()).find((d) => d.name.toLowerCase() === domain);
  if (!info) {
    return [{ label: "Dominio en Purelymail", status: "pendiente", detail: "Todavía no está agregado. Usa Configurar dominio." }];
  }
  return [{ label: "Dominio en Purelymail", status: "ok" }, ...dnsSummarySteps(info.dnsSummary)];
}
