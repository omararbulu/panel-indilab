import "server-only";
import { env } from "./env";

const BASE_URL = process.env.CLOUDFLARE_API_URL || "https://api.cloudflare.com/client/v4";

export class CloudflareError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CloudflareError";
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env("CLOUDFLARE_API_TOKEN")}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new CloudflareError("no se pudo conectar. Intenta de nuevo.");
  }
  const data = (await res.json().catch(() => null)) as {
    success?: boolean;
    errors?: { message?: string }[];
    result?: T;
  } | null;
  if (!res.ok || !data?.success) {
    const message = data?.errors?.map((e) => e.message).filter(Boolean).join("; ");
    throw new CloudflareError(message || `error ${res.status}`);
  }
  return data.result as T;
}

export type Zone = { id: string; name: string; status: string; name_servers?: string[] };

export type DnsRecord = {
  id?: string;
  type: string;
  name: string;
  content?: string;
  priority?: number;
  data?: { priority: number; weight: number; port: number; target: string };
  ttl?: number;
  proxied?: boolean;
};

export async function findZone(domain: string): Promise<Zone | null> {
  const zones = await call<Zone[]>("GET", `/zones?name=${encodeURIComponent(domain)}`);
  return zones[0] ?? null;
}

export async function listRecords(zoneId: string): Promise<DnsRecord[]> {
  return call<DnsRecord[]>("GET", `/zones/${zoneId}/dns_records?per_page=5000`);
}

export async function createRecord(zoneId: string, record: DnsRecord): Promise<DnsRecord> {
  return call<DnsRecord>("POST", `/zones/${zoneId}/dns_records`, { ttl: 1, ...record });
}

export async function deleteRecord(zoneId: string, recordId: string): Promise<void> {
  await call<unknown>("DELETE", `/zones/${zoneId}/dns_records/${recordId}`);
}
