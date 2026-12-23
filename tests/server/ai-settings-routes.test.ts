import { describe, expect, test } from "bun:test";
import { createApiKeys, type KeyStore } from "../../src/server/ai/api-key.ts";
import { createOpenRouterClient } from "../../src/server/ai/openrouter.ts";
import { createApp } from "../../src/server/app.ts";
import { z } from "zod";

const KEY = "sk-or-v1-0123456789abcdef0123456789";

function memoryStore(initial: string | null = null): KeyStore & { value: string | null } {
  return {
    value: initial,
    get() { return Promise.resolve(this.value); },
    set(value) { this.value = value; return Promise.resolve(); },
    delete() { this.value = null; return Promise.resolve(); },
  };
}

function appWith(store: KeyStore, envKey?: string) {
  return createApp({ apiKeys: createApiKeys({ envKey, store }) });
}

function save(app: ReturnType<typeof createApp>, apiKey: unknown) {
  return app.request("/api/settings/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey }),
  });
}

describe("AI key settings", () => {
  test("saves, reports and removes a key without ever returning it", async () => {
    const store = memoryStore();
    const app = appWith(store);

    expect(await (await app.request("/api/settings/ai")).json()).toMatchObject({ keySource: "none" });

    const saved = await save(app, `  ${KEY}  `);
    const body = await saved.text();
    expect(saved.status).toBe(200);
    expect(JSON.parse(body)).toMatchObject({ keySource: "saved" });
    expect(body).not.toContain(KEY);
    expect(store.value).toBe(KEY);

    const removed = await app.request("/api/settings/ai", { method: "DELETE" });
    expect(await removed.json()).toMatchObject({ keySource: "none" });
    expect(store.value).toBeNull();
  });

  test("an environment key wins over a saved one", async () => {
    const app = appWith(memoryStore(KEY), "sk-or-from-environment");
    expect(await (await app.request("/api/settings/ai")).json()).toMatchObject({ keySource: "environment" });
  });

  test("rejects a malformed key without echoing it", async () => {
    const store = memoryStore();
    const response = await save(appWith(store), "short secret");
    expect(response.status).toBe(400);
    expect(await response.text()).not.toContain("short secret");
    expect(store.value).toBeNull();
  });

  test("a credential store failure surfaces its cause", async () => {
    const store = memoryStore();
    store.set = () => Promise.reject(new Error("Credential store is locked"));
    const response = await save(appWith(store), KEY);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not save the key: Credential store is locked" });
  });

  test("a key saved while the app is running is used by the next request", async () => {
    const store = memoryStore();
    const apiKeys = createApiKeys({ envKey: undefined, store });
    const sent: string[] = [];
    const ai = createOpenRouterClient({
      apiKeys,
      fetchImpl: (_url, init) => {
        sent.push(new Headers(init?.headers).get("Authorization") ?? "");
        return Promise.resolve(Response.json({ choices: [{ message: { content: '{"ok":true}' } }] }));
      },
    });
    const request = { system: "s", parts: [], schemaName: "check", schema: z.object({ ok: z.boolean() }) };

    await expect(ai.completeStructured(request)).rejects.toThrow("Settings");
    await apiKeys.save(KEY);
    expect(await ai.completeStructured(request)).toEqual({ ok: true });
    expect(sent).toEqual([`Bearer ${KEY}`]);
  });
});
