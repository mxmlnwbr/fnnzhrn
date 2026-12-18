import "server-only";
import { getCache } from "@vercel/functions";
import { requireUser } from "@/lib/auth";

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36";

export type FetchOptions = {
  headers?: Record<string, string>;
  timeout?: number;
  /** Seconds the upstream response is kept in Vercel's Runtime Cache. */
  revalidate?: number;
};

/**
 * Not Next.js's data cache (`next: { revalidate }`): it refreshes a stale entry in the background without the
 * request's signal, so a hanging source kept the function running until its 60 s limit. The Runtime Cache is
 * shared by all instances in a region; items over 2 MB are not stored and are fetched every time.
 */
const cacheKey = (url: string) => `cockpit:${url}`;

async function cached(url: string): Promise<string | null> {
  try {
    const value = await getCache().get(cacheKey(url));
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

export async function fetchText(url: string, { headers = {}, timeout = 12000, revalidate = 0 }: FetchOptions = {}) {
  if (revalidate > 0) {
    const hit = await cached(url);
    if (hit !== null) return hit;
  }
  const host = new URL(url).host;
  let res: Response;
  let text: string;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": BROWSER_UA, ...headers },
      signal: AbortSignal.timeout(timeout),
      cache: "no-store",
    });
    // The timeout also covers reading the body.
    text = await res.text();
  } catch (e) {
    // The tiles show these messages as they are.
    const name = (e as Error).name;
    throw new Error(name === "TimeoutError" || name === "AbortError" ? `Quelle antwortet nicht (${host})` : `Quelle nicht erreichbar (${host})`);
  }
  if (!res.ok) throw new Error(`Quelle antwortet mit ${res.status} (${host})`);
  if (revalidate > 0) await getCache().set(cacheKey(url), text, { ttl: revalidate }).catch(() => undefined);
  return text;
}

export async function fetchJson<T = unknown>(url: string, opts: FetchOptions = {}): Promise<T> {
  return JSON.parse(await fetchText(url, { ...opts, headers: { Accept: "application/json, text/plain, */*", ...opts.headers } }));
}

export type Failed = { error: string };

/** Runs fn over items with limited concurrency; a failure becomes { error } instead of failing the batch. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<(R | Failed)[]> {
  const out: (R | Failed)[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i], i);
      } catch (e) {
        out[i] = { error: String((e as Error).message || e) };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export function failed(x: unknown): x is Failed {
  return typeof x === "object" && x !== null && "error" in x;
}

export class BadRequest extends Error {}

/**
 * GET handler for a cockpit endpoint: authorized members only, errors as JSON.
 * Responses are cached in the browser only; upstream data is cached server-side via `revalidate`.
 */
export function cockpitRoute(fn: (params: URLSearchParams) => Promise<unknown>, browserMaxAge = 60) {
  return async function GET(request: Request) {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    try {
      const body = await fn(new URL(request.url).searchParams);
      return Response.json(body, { headers: { "Cache-Control": `private, max-age=${browserMaxAge}` } });
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: e instanceof BadRequest ? 400 : 502 });
    }
  };
}
