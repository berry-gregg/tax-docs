import { createApiKeys } from "./ai/api-key.ts";
import { createOpenRouterClient } from "./ai/openrouter.ts";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { connectDb } from "./db/client.ts";
import { isLoopbackHost } from "./middleware/local-only.ts";
import { failInterruptedDocuments } from "./pipeline/orchestrator.ts";
import { createRunner } from "./pipeline/runner.ts";
import { seedIfEmpty } from "./seed/seed.ts";

/** Connects the database, seeds the demo book on first run, and listens. Shared by dev and the desktop app. */
export async function startServer(opts: { port: number }) {
  const apiKeys = createApiKeys();
  const ai = createOpenRouterClient({ apiKeys });
  const app = createApp({
    runner: createRunner({ ai }),
    ai,
    apiKeys,
    localOnly: isLoopbackHost(config.host),
    webRoot: config.webRoot,
  });

  const db = await connectDb();
  if (await seedIfEmpty(db)) {
    console.log("seeded demo book");
  }
  const interrupted = await failInterruptedDocuments(db);
  if (interrupted > 0) {
    console.log(`marked ${interrupted} interrupted document(s) as failed`);
  }

  return Bun.serve({ hostname: config.host, port: opts.port, fetch: app.fetch });
}
