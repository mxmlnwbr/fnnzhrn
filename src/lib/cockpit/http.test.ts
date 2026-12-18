import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ requireUser: vi.fn() }));
const store = new Map<string, { value: unknown; ttl?: number }>();
vi.mock("@vercel/functions", () => ({
  getCache: () => ({
    get: async (key: string) => store.get(key)?.value ?? null,
    set: async (key: string, value: unknown, options?: { ttl?: number }) => void store.set(key, { value, ttl: options?.ttl }),
  }),
}));
const { fetchText } = await import("./http");

let server: Server;
let base: string;
let hits = 0;

beforeAll(async () => {
  server = createServer((req, res) => {
    hits++;
    if (req.url === "/hang") return; // never answers, like Nasdaq on 2026-12-18
    if (req.url === "/stall") {
      res.writeHead(200);
      res.write("partial"); // headers and a first chunk, then nothing
      return;
    }
    res.end(`body ${hits}`);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  store.clear();
  hits = 0;
});

describe("fetchText", () => {
  it("gives up on a source that never answers, also when the response is cached", async () => {
    const started = Date.now();
    await expect(fetchText(`${base}/hang`, { timeout: 300, revalidate: 3600 })).rejects.toThrow("Quelle antwortet nicht");
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("gives up when the body stops halfway", async () => {
    await expect(fetchText(`${base}/stall`, { timeout: 300 })).rejects.toThrow("Quelle antwortet nicht");
  });

  it("keeps a response for `revalidate` seconds and serves it from the cache", async () => {
    expect(await fetchText(`${base}/ok`, { revalidate: 600 })).toBe("body 1");
    expect(await fetchText(`${base}/ok`, { revalidate: 600 })).toBe("body 1");
    expect(hits).toBe(1);
    expect([...store.values()]).toEqual([{ value: "body 1", ttl: 600 }]);
  });

  it("does not cache without `revalidate`", async () => {
    expect(await fetchText(`${base}/ok`)).toBe("body 1");
    expect(await fetchText(`${base}/ok`)).toBe("body 2");
    expect(store.size).toBe(0);
  });
});
