import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MongoClient } from "mongodb";
import { MongoBinary } from "mongodb-memory-server-core";
import { z } from "zod";
import { startEmbeddedMongo } from "../../src/server/db/embedded.ts";

const dataDir = await mkdtemp(join(tmpdir(), "tax-docs-mongo-"));
const mongodPath = await MongoBinary.getPath();

afterAll(() => rm(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

async function withClient<T>(uri: string, use: (client: MongoClient) => Promise<T>): Promise<T> {
  const client = await new MongoClient(uri).connect();
  try {
    return await use(client);
  } finally {
    await client.close();
  }
}

describe("embedded MongoDB", () => {
  test("keeps data across restarts, and reuses a database left running by a crash", async () => {
    const first = await startEmbeddedMongo({ mongodPath, dataDir });
    await withClient(first.uri, (client) => client.db("t").collection("c").insertOne({ kept: true }));

    const adopted = await startEmbeddedMongo({ mongodPath, dataDir });
    expect(adopted.uri).toBe(first.uri);
    await adopted.stop();

    const second = await startEmbeddedMongo({ mongodPath, dataDir });
    const count = await withClient(second.uri, (client) => client.db("t").collection("c").countDocuments());
    await second.stop();
    expect(count).toBe(1);
  }, 60_000);

  test("an acknowledged write survives the database being killed right after it", async () => {
    const running = await startEmbeddedMongo({ mongodPath, dataDir });
    const client = await new MongoClient(running.uri).connect();
    const { pid } = z.object({ pid: z.coerce.number() }).parse(await client.db("admin").command({ serverStatus: 1 }));
    await client.db("t").collection("crash").insertOne({ kept: true });
    process.kill(pid, "SIGKILL");
    await client.close().catch(() => undefined);

    const restarted = await startEmbeddedMongo({ mongodPath, dataDir });
    const count = await withClient(restarted.uri, (next) => next.db("t").collection("crash").countDocuments());
    await restarted.stop();
    expect(count).toBe(1);
  }, 60_000);

  test("a database that cannot start reports why", async () => {
    await expect(startEmbeddedMongo({ mongodPath: process.execPath, dataDir: join(dataDir, "bad") })).rejects.toThrow(
      "Database did not start",
    );
  }, 60_000);
});
