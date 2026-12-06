import "server-only";

// Especificación oficial: https://news.purelymail.com/api/index.html
// Todas las operaciones son POST con cuerpo JSON y la clave va en el
// encabezado Purelymail-Api-Token. Las claves NUNCA llegan al navegador.

const BASE_URL = process.env.PURELYMAIL_API_URL || "https://purelymail.com/api/v0";

export class PurelymailError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "PurelymailError";
    this.status = status;
  }
}

async function call<T>(apiKey: string, operation: string, body: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/${operation}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Purelymail-Api-Token": apiKey },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new PurelymailError("no se pudo conectar. Intenta de nuevo.");
  }

  const text = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new PurelymailError(`respuesta inesperada (código ${res.status}).`);
  }

  const obj = (data ?? {}) as Record<string, unknown>;
  // La especificación no documenta las respuestas de error; se cubren las variantes posibles.
  if (!res.ok || obj.type === "error" || !("result" in obj)) {
    const message =
      (typeof obj.message === "string" && obj.message) ||
      (typeof obj.code === "string" && obj.code) ||
      `rechazó la operación (código ${res.status}).`;
    throw new PurelymailError(message, res.status >= 400 && res.status < 500 ? 400 : 502);
  }
  return obj.result as T;
}

export function purelymail(apiKey: string) {
  return {
    async listUsers(): Promise<string[]> {
      const r = await call<{ users?: string[] }>(apiKey, "listUser");
      return r.users ?? [];
    },
    async createUser(userName: string, domainName: string, password: string) {
      await call(apiKey, "createUser", {
        userName,
        domainName,
        password,
        sendWelcomeEmail: false, // la bienvenida la das tú, con tu marca
        enablePasswordReset: false, // el cambio de contraseña se hace desde el panel
        enableSearchIndexing: true,
      });
    },
    async setPassword(address: string, newPassword: string) {
      await call(apiKey, "modifyUser", { userName: address, newPassword });
    },
    async deleteUser(address: string) {
      await call(apiKey, "deleteUser", { userName: address });
    },
    async getOwnershipCode(): Promise<string> {
      const r = await call<{ code: string }>(apiKey, "getOwnershipCode");
      return r.code;
    },
    async listDomains(): Promise<PmDomain[]> {
      const r = await call<{ domains?: PmDomain[] }>(apiKey, "listDomains", { includeShared: false });
      return r.domains ?? [];
    },
    async addDomain(domainName: string) {
      await call(apiKey, "addDomain", { domainName });
    },
    async recheckDns(name: string) {
      await call(apiKey, "updateDomainSettings", { name, recheckDns: true });
    },
    /** Saldo de la cuenta en dólares. La API lo devuelve como texto decimal. */
    async checkAccountCredit(): Promise<number> {
      const r = await call<{ credit: string }>(apiKey, "checkAccountCredit");
      const value = Number.parseFloat(r.credit);
      if (!Number.isFinite(value)) throw new PurelymailError("saldo con formato inesperado.");
      return value;
    },
  };
}

export type PmDomain = {
  name: string;
  isShared: boolean;
  dnsSummary: { passesMx: boolean; passesSpf: boolean; passesDkim: boolean; passesDmarc: boolean };
};
