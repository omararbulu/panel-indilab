import "server-only";
import { HttpError } from "./api";
import type { Commercial, Plan } from "./db";

export const PLAN_LABELS: Record<Plan, string> = {
  correo: "Correo",
  "correo-web": "Correo + Web",
  otro: "Otro",
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function money(value: unknown, label: string): number | null {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  // Acepta "480", "480.50", "S/ 480" o "1,200" (coma de miles).
  const s = String(value).trim().replace(/^s\/\s*/i, "").replace(/,/g, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) throw new HttpError(`${label} no es un monto válido.`, 400);
  return Number(s);
}

function date(value: unknown, label: string): string | null {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) return null;
  if (!DATE_RE.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) {
    throw new HttpError(`${label} no es una fecha válida.`, 400);
  }
  return s;
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Suma un año a una fecha AAAA-MM-DD (29 de febrero pasa a 28). */
export function plusOneYear(d: string): string {
  const [y, m, day] = d.split("-").map(Number);
  const next = new Date(Date.UTC(y + 1, m - 1, day));
  if (next.getUTCMonth() !== m - 1) next.setUTCDate(0);
  return next.toISOString().slice(0, 10);
}

export function todayLima(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
}

/**
 * Lee y valida los datos comerciales que llegan de un formulario.
 * Con `current`, los campos que no vienen en el cuerpo conservan su valor actual.
 */
export function parseCommercial(body: Record<string, unknown>, current?: Commercial): Commercial {
  const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);
  const plan = has("plan")
    ? ((["correo", "correo-web", "otro"].includes(String(body.plan)) ? body.plan : "correo") as Plan)
    : current?.plan ?? "correo";
  const startDate = has("startDate")
    ? date(body.startDate, "La fecha de alta") ?? current?.startDate ?? todayLima()
    : current?.startDate ?? todayLima();
  const renewalDate = has("renewalDate")
    ? date(body.renewalDate, "La fecha de renovación") ?? plusOneYear(startDate)
    : current?.renewalDate ?? plusOneYear(startDate);
  return {
    plan,
    price: has("price") ? money(body.price, "El precio") : current?.price ?? null,
    renewalPrice: has("renewalPrice") ? money(body.renewalPrice, "El precio de renovación") : current?.renewalPrice ?? null,
    includes: has("includes") ? text(body.includes, 1000) : current?.includes ?? "",
    startDate,
    renewalDate,
    contactName: has("contactName") ? text(body.contactName, 120) : current?.contactName ?? "",
    contactPhone: has("contactPhone") ? text(body.contactPhone, 40) : current?.contactPhone ?? "",
    notes: has("notes") ? text(body.notes, 3000) : current?.notes ?? "",
  };
}

/** Días que faltan para la renovación (negativo si ya pasó). */
export function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const today = Date.parse(`${todayLima()}T00:00:00Z`);
  const target = Date.parse(`${dateStr}T00:00:00Z`);
  return Math.round((target - today) / 86_400_000);
}

export function formatDate(dateStr: string | null): string {
  if (!dateStr) return "Sin fecha";
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-PE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatSoles(n: number | null): string {
  return n === null ? "—" : `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function renewalHint(days: number | null): { level: "bien" | "pronto" | "vencido"; text: string } {
  if (days === null) return { level: "bien", text: "Sin fecha de renovación" };
  if (days < 0) return { level: "vencido", text: `Renovación vencida hace ${-days} ${-days === 1 ? "día" : "días"}` };
  if (days === 0) return { level: "pronto", text: "Renueva hoy" };
  if (days <= 30) return { level: "pronto", text: `Renueva en ${days} ${days === 1 ? "día" : "días"}` };
  return { level: "bien", text: `Renueva en ${Math.round(days / 30)} meses` };
}
