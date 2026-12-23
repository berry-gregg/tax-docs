import { describe, expect, test } from "bun:test";
import { createApp } from "../../src/server/app.ts";
import { isLoopbackHost } from "../../src/server/middleware/local-only.ts";

const app = createApp({ localOnly: true });

function status(path: string, init: RequestInit & { headers: Record<string, string> }) {
  return Promise.resolve(app.request(path, init)).then((response) => response.status);
}

describe("local-only guard", () => {
  test("recognizes loopback hosts with and without a port", () => {
    for (const host of ["127.0.0.1", "127.0.0.1:3417", "localhost:3000", "[::1]:3000"]) {
      expect(isLoopbackHost(host)).toBe(true);
    }
    for (const host of [undefined, "", "evil.example", "127.0.0.1.evil.example:3417", "localhost.evil.example"]) {
      expect(isLoopbackHost(host)).toBe(false);
    }
  });

  test("rejects a request that reached loopback through another hostname (DNS rebinding)", async () => {
    expect(await status("/api/unknown", { headers: { Host: "evil.example:3417" } })).toBe(403);
    expect(await status("/api/unknown", { headers: { Host: "127.0.0.1:3417" } })).toBe(404);
  });

  test("rejects a request sent by another website's page, for reads and writes", async () => {
    const headers = { Host: "127.0.0.1:3417", Origin: "https://evil.example" };
    expect(await status("/api/unknown", { method: "POST", headers })).toBe(403);
    expect(await status("/api/unknown", { method: "POST", headers: { ...headers, Origin: "null" } })).toBe(403);
    expect(await status("/api/unknown", { headers: { Host: "127.0.0.1:3417", "Sec-Fetch-Site": "cross-site" } })).toBe(403);
    expect(await status("/api/unknown", { method: "POST", headers: { ...headers, Origin: "http://127.0.0.1:3417" } })).toBe(404);
  });
});
