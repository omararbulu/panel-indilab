import "server-only";
import { apiKeyFor } from "./clients";
import { purelymail } from "./purelymail";

// El plan simple de Purelymail cuesta USD 10 al año y se descuenta del saldo poco a poco.
const YEARLY_COST = 10;
// Por debajo de USD 2 Purelymail recarga sola si la cuenta tiene recarga automática.
// Si el saldo baja de este umbral, probablemente no la tiene.
export const LOW_CREDIT = 2;

export type CreditInfo =
  | { ok: true; credit: number; months: number; level: "bien" | "bajo" | "agotado" }
  | { ok: false; error: string };

export async function creditFor(clientId: number): Promise<CreditInfo> {
  try {
    const credit = await purelymail(await apiKeyFor(clientId)).checkAccountCredit();
    const months = Math.max(0, (credit / YEARLY_COST) * 12);
    const level = credit <= 0 ? "agotado" : credit < LOW_CREDIT ? "bajo" : "bien";
    return { ok: true, credit, months, level };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

/** Consulta el saldo de varios clientes en paralelo. Un error en uno no frena a los demás. */
export async function creditsFor(clientIds: number[]): Promise<Map<number, CreditInfo>> {
  const results = await Promise.all(clientIds.map(async (id) => [id, await creditFor(id)] as const));
  return new Map(results);
}

export function describeCredit(info: CreditInfo): { text: string; hint: string } {
  if (!info.ok) return { text: "Sin dato", hint: `No se pudo consultar: ${info.error}` };
  const amount = `USD ${info.credit.toFixed(2)}`;
  if (info.level === "agotado") {
    return { text: amount, hint: "Sin saldo: el envío de correos se pausa. Recarga ya." };
  }
  const whole = Math.floor(info.months);
  const months =
    whole >= 2 ? `alcanza para unos ${whole} meses` : whole === 1 ? "alcanza para un mes más o menos" : "alcanza para menos de un mes";
  if (info.level === "bajo") {
    return { text: amount, hint: `Saldo bajo, ${months}. Revisa si la cuenta tiene recarga automática.` };
  }
  return { text: amount, hint: `${months[0].toUpperCase()}${months.slice(1)} con el plan de USD 10 al año.` };
}
