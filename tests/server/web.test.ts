import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../../src/server/app.ts";

const root = await mkdtemp(join(tmpdir(), "tax-docs-web-"));
const webRoot = join(root, "web");
await mkdir(join(webRoot, "assets"), { recursive: true });
await writeFile(join(webRoot, "index.html"), "<title>Tax Docs</title>");
await writeFile(join(webRoot, "assets", "app.js"), "export {};");
await writeFile(join(root, "secret.txt"), "outside");
const app = createApp({ webRoot });

afterAll(() => rm(root, { recursive: true, force: true }));

describe("bundled web client", () => {
  test("serves the page at the root and at client-side routes", async () => {
    for (const path of ["/", "/documents/doc-1", "/portal/portal-northgate"]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/html");
      expect(await response.text()).toContain("Tax Docs");
    }
  });

  test("serves assets with their type, and 404s a missing asset instead of returning the page", async () => {
    const asset = await app.request("/assets/app.js");
    expect(asset.status).toBe(200);
    expect(asset.headers.get("content-type")).toContain("javascript");
    expect((await app.request("/assets/missing.js")).status).toBe(404);
  });

  test("never serves files outside the web folder", async () => {
    for (const path of ["/..%2fsecret.txt", "/%2e%2e/secret.txt", "/..%5csecret.txt", "/assets/..%2f..%2fsecret.txt"]) {
      const response = await app.request(path);
      expect(await response.text()).not.toContain("outside");
    }
  });

  test("unknown API paths stay JSON 404s", async () => {
    const response = await app.request("/api/nope");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
  });
});
