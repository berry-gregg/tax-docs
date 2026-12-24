import { afterEach, expect, test } from "bun:test";
import { connectDb, disconnectDb } from "../../src/server/db/client.ts";
import { recordsCollection } from "../../src/server/db/collections.ts";

afterEach(disconnectDb);

async function serverPid(): Promise<number> {
  return Number((await (await connectDb()).admin().serverStatus()).pid);
}

test("reconnecting reuses the running test database, emptied", async () => {
  const pid = await serverPid();
  await recordsCollection(await connectDb()).insertOne({ id: "left-over" } as never);
  await disconnectDb();

  expect(await serverPid()).toBe(pid);
  expect(await recordsCollection(await connectDb()).countDocuments()).toBe(0);
});

test("a test database that died is replaced, so one failure cannot fail every later test", async () => {
  const pid = await serverPid();
  await disconnectDb();
  process.kill(pid);
  await Bun.sleep(500);

  expect(await serverPid()).not.toBe(pid);
});
