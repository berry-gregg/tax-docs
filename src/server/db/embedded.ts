import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { MongoClient } from "mongodb";
import { z } from "zod";

const START_TIMEOUT_MS = 30_000;
const POLL_MS = 150;
const PROBE_TIMEOUT_MS = 1_500;
const LOG_TAIL_LINES = 5;

export type EmbeddedMongo = { uri: string; stop(): Promise<void> };

const stateSchema = z.object({ port: z.number().int().positive() });
const optionsSchema = z.object({ parsed: z.object({ storage: z.object({ dbPath: z.string() }) }) });

/** `journal=true`: a write is acknowledged only once it is on disk, so a crash cannot lose a saved change. */
function uriFor(port: number): string {
  return `mongodb://127.0.0.1:${port}/?directConnection=true&journal=true`;
}

async function withAdmin<T>(uri: string, use: (client: MongoClient) => Promise<T>): Promise<T> {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: PROBE_TIMEOUT_MS });
  try {
    await client.connect();
    return await use(client);
  } finally {
    await client.close();
  }
}

/** True only when the server on this port is ours: same database folder, not merely some MongoDB. */
async function servesFolder(uri: string, dbPath: string): Promise<boolean> {
  try {
    const options = await withAdmin(uri, (client) => client.db("admin").command({ getCmdLineOpts: 1 }));
    return resolve(optionsSchema.parse(options).parsed.storage.dbPath) === dbPath;
  } catch {
    return false;
  }
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => (address && typeof address === "object" ? done(address.port) : fail(new Error("No free port"))));
    });
  });
}

async function logTail(logPath: string): Promise<string> {
  const log = await readFile(logPath, "utf8").catch(() => "");
  return log.trim().split("\n").slice(-LOG_TAIL_LINES).join("\n") || "no log was written";
}

/**
 * Runs the bundled MongoDB for the desktop app, on loopback, with its files in the user's profile.
 * If the app crashed and left the database running, it is reused: a second one could not open the
 * same folder.
 */
export async function startEmbeddedMongo(opts: { mongodPath: string; dataDir: string }): Promise<EmbeddedMongo> {
  const dbPath = resolve(opts.dataDir, "database");
  const statePath = join(opts.dataDir, "database.json");
  const logPath = join(opts.dataDir, "logs", "database.log");
  await mkdir(dbPath, { recursive: true });
  await mkdir(join(opts.dataDir, "logs"), { recursive: true });

  const saved = stateSchema.safeParse(await readFile(statePath, "utf8").then(JSON.parse).catch(() => null));
  if (saved.success && (await servesFolder(uriFor(saved.data.port), dbPath))) {
    return handle(uriFor(saved.data.port), dbPath);
  }

  const port = await freePort();
  await rm(logPath, { force: true });
  const mongod = Bun.spawn(
    [
      opts.mongodPath,
      "--dbpath", dbPath,
      "--port", String(port),
      "--bind_ip", "127.0.0.1",
      "--logpath", logPath,
      "--wiredTigerCacheSizeGB", "0.25",
    ],
    { stdout: "ignore", stderr: "ignore", stdin: "ignore", windowsHide: true },
  );

  const uri = uriFor(port);
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline && mongod.exitCode === null) {
    if (await servesFolder(uri, dbPath)) {
      await writeFile(statePath, JSON.stringify({ port }));
      return handle(uri, dbPath);
    }
    await Bun.sleep(POLL_MS);
  }

  const reason = mongod.exitCode === null ? `not ready after ${START_TIMEOUT_MS / 1000}s` : `exit code ${mongod.exitCode}`;
  mongod.kill();
  throw new Error(`Database did not start (${reason}): ${await logTail(logPath)}`);
}

function handle(uri: string, dbPath: string): EmbeddedMongo {
  return {
    uri,
    async stop() {
      // The server drops the connection as it shuts down, so a network error here is success.
      await withAdmin(uri, (client) => client.db("admin").command({ shutdown: 1 })).catch(() => undefined);
      const deadline = Date.now() + START_TIMEOUT_MS;
      while (Date.now() < deadline && (await servesFolder(uri, dbPath))) {
        await Bun.sleep(POLL_MS);
      }
    },
  };
}
