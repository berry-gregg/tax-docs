import { createWriteStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { format } from "node:util";
import { z } from "zod";
import { healthResponseSchema } from "../shared/schemas/health.ts";
import { createApiKeys } from "../server/ai/api-key.ts";
import { config } from "../server/config.ts";
import { disconnectDb } from "../server/db/client.ts";
import { startServer } from "../server/start.ts";
import { openWindow } from "./window.ts";

/** Stable, so a copied portal link still works the next time the app runs. */
const PREFERRED_PORT = 34170;
const HEALTH_TIMEOUT_MS = 1_500;

const instanceSchema = z.object({ port: z.number().int().positive() });

function urlFor(port: number): string {
  return `http://127.0.0.1:${port}`;
}

/** The port of a copy that is already running, so a second launch opens a window instead of a second server. */
async function runningPort(instancePath: string): Promise<number | undefined> {
  try {
    const { port } = instanceSchema.parse(JSON.parse(await readFile(instancePath, "utf8")));
    const response = await fetch(`${urlFor(port)}/api/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    healthResponseSchema.parse(await response.json());
    return port;
  } catch {
    return undefined; // No file, nothing listening, or something that is not this app.
  }
}

async function serve() {
  try {
    return await startServer({ port: PREFERRED_PORT });
  } catch (error) {
    if ((error as { code?: string }).code !== "EADDRINUSE") {
      throw error;
    }
    return startServer({ port: 0 });
  }
}

/** There is no console window, so console output goes to a log file next to the data. */
function logToFile(path: string): void {
  const log = createWriteStream(path);
  for (const level of ["log", "warn", "error"] as const) {
    console[level] = (...args: unknown[]) => {
      log.write(`${new Date().toISOString()} ${level} ${format(...args)}\n`);
    };
  }
}

async function showStartupError(dataDir: string, message: string): Promise<void> {
  const page = join(dataDir, "startup-error.html");
  await writeFile(
    page,
    `<!doctype html><meta charset="utf-8"><title>Tax Docs could not start</title>
<body style="font:16px/1.5 'Segoe UI',sans-serif;max-width:640px;margin:64px auto;padding:0 24px">
<h1 style="font-size:24px">Tax Docs could not start</h1>
<pre style="white-space:pre-wrap;background:#f4f4f1;padding:16px">${Bun.escapeHTML(message)}</pre>
<p>Your data has not been changed. Logs are in <code>${Bun.escapeHTML(join(dataDir, "logs"))}</code>.</p>`,
  );
  await openWindow(pathToFileURL(page).href, dataDir);
}

async function main(dataDir: string): Promise<void> {
  await mkdir(join(dataDir, "logs"), { recursive: true });
  const instancePath = join(dataDir, "app.json");
  const headless = process.argv.includes("--no-window");

  const existing = await runningPort(instancePath);
  if (existing !== undefined) {
    if (!headless) {
      await openWindow(urlFor(existing), dataDir);
    }
    return;
  }

  logToFile(join(dataDir, "logs", "app.log"));
  try {
    const server = await serve();
    const port = server.port ?? PREFERRED_PORT;
    await writeFile(instancePath, JSON.stringify({ port }));
    console.log(`Tax Docs running at ${urlFor(port)}`);

    if (headless) {
      return; // The server keeps the process alive; used by the installer test.
    }

    await openWindow(urlFor(port), dataDir);
    await server.stop(true);
    await disconnectDb();
    console.log("closed");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    await disconnectDb();
    if (!headless) {
      await showStartupError(dataDir, message);
    }
    process.exit(1);
  }
  process.exit(0);
}

if (!config.dataDir) {
  throw new Error("The desktop entry point must be built with scripts/build-windows.ts");
}
if (process.argv.includes("--forget-key")) {
  await createApiKeys().remove(); // The uninstaller runs this, so no key outlives the app.
  process.exit(0);
}
await main(config.dataDir);
