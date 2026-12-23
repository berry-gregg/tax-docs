import { Hono, type Context } from "hono";
import { aiSettingsSchema, saveApiKeyInputSchema } from "../../shared/schemas/settings.ts";
import { zodIssueSummary } from "../../shared/zod-issue-summary.ts";
import type { ApiKeys } from "../ai/api-key.ts";
import { config } from "../config.ts";

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createSettingsRoutes(apiKeys: ApiKeys): Hono {
  const routes = new Hono();

  async function respond(c: Context, action: string, work: () => Promise<void> = async () => {}) {
    try {
      await work();
      return c.json(aiSettingsSchema.parse({ keySource: await apiKeys.source(), model: config.openrouterModel }));
    } catch (error) {
      const message = `Could not ${action} the key: ${messageOf(error)}`;
      console.error(message);
      return c.json({ error: message }, 500);
    }
  }

  routes.get("/ai", (c) => respond(c, "read"));

  routes.post("/ai", async (c) => {
    const parsed = saveApiKeyInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: zodIssueSummary(parsed.error) }, 400);
    }
    return respond(c, "save", () => apiKeys.save(parsed.data.apiKey));
  });

  routes.delete("/ai", (c) => respond(c, "remove", () => apiKeys.remove()));

  return routes;
}
