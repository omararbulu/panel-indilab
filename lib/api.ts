import "server-only";
import { NextResponse } from "next/server";
import { CloudflareError } from "./cloudflare";
import { PurelymailError } from "./purelymail";
import { getSession, type Session } from "./session";

export class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

type Role = "admin" | "any";

/** Ejecuta un manejador con sesión válida y convierte los errores en respuestas claras. */
export async function handle(
  role: Role,
  fn: (session: Session) => Promise<Response>,
): Promise<Response> {
  const session = await getSession();
  if (!session) return jsonError("Tu sesión expiró. Vuelve a ingresar.", 401);
  if (role === "admin" && session.role !== "admin") return jsonError("No tienes permiso.", 403);
  try {
    return await fn(session);
  } catch (err) {
    if (err instanceof HttpError) return jsonError(err.message, err.status);
    if (err instanceof PurelymailError) return jsonError(`Purelymail: ${err.message}`, err.status);
    if (err instanceof CloudflareError) return jsonError(`Cloudflare: ${err.message}`, 502);
    console.error("[panel] error inesperado", err);
    return jsonError("Ocurrió un error inesperado. Revisa los logs.", 500);
  }
}

export async function readJson<T extends Record<string, unknown>>(request: Request): Promise<Partial<T>> {
  return ((await request.json().catch(() => ({}))) ?? {}) as Partial<T>;
}

export function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function parseId(value: string): number {
  const id = Number.parseInt(value, 10);
  if (!Number.isFinite(id) || id <= 0) throw new HttpError("Identificador inválido.", 400);
  return id;
}
