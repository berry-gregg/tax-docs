import { MongoClient, type Db } from "mongodb";
import type { MongoMemoryServer } from "mongodb-memory-server";
import { config } from "../config.ts";
import { ensureIndexes } from "./collections.ts";
import { startEmbeddedMongo, type EmbeddedMongo } from "./embedded.ts";

let client: MongoClient | null = null;
let db: Db | null = null;
let memoryServer: MongoMemoryServer | null = null;
let embedded: EmbeddedMongo | null = null;

/**
 * Tests always isolate: `bun test` sets NODE_ENV=test, and test setup wipes collections with
 * deleteMany({}) — pointing that at a configured MONGODB_URI would destroy the dev database
 * (and race a running dev server). Everything else honors the configured URI.
 */
export function shouldUseMemoryServer(nodeEnv: string, mongodbUri: string | undefined): boolean {
  return nodeEnv === "test" || !mongodbUri;
}

/**
 * Tests disconnect after every case. Booting a server each time costs about a second, and one slow
 * boot trips Bun's test timeout, which kills every child process. So a test run shares one server.
 */
const sharesMemoryServer = config.nodeEnv === "test";

/** Asks the operating system: in a long run, Bun can leave `exitCode` null after the process has died. */
function isRunning(server: MongoMemoryServer): boolean {
  const pid = server.instanceInfo?.instance.mongodProcess?.pid;
  if (!pid) {
    return false;
  }
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
}

async function resolveMongoUri(): Promise<string> {
  if (!shouldUseMemoryServer(config.nodeEnv, config.mongodbUri) && config.mongodbUri) {
    return config.mongodbUri;
  }

  if (config.nodeEnv !== "test" && config.mongodPath && config.dataDir) {
    embedded = await startEmbeddedMongo({ mongodPath: config.mongodPath, dataDir: config.dataDir });
    return embedded.uri;
  }

  if (memoryServer && isRunning(memoryServer)) {
    return memoryServer.getUri();
  }

  // Loaded on demand: the desktop app ships a real database and never needs this package.
  const { MongoMemoryServer } = await import("mongodb-memory-server");
  memoryServer = await MongoMemoryServer.create();
  return memoryServer.getUri();
}

export async function connectDb(): Promise<Db> {
  if (db) {
    return db;
  }

  const uri = await resolveMongoUri();
  client = new MongoClient(uri);
  await client.connect();
  db = client.db(config.mongodbDbName);
  if (sharesMemoryServer) {
    await db.dropDatabase();
  }
  await ensureIndexes(db);
  return db;
}

export function getDb(): Db {
  if (!db) {
    throw new Error("Database is not connected. Call connectDb() first.");
  }

  return db;
}

export async function disconnectDb(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }

  if (memoryServer && !sharesMemoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }

  if (embedded) {
    await embedded.stop();
    embedded = null;
  }
}
