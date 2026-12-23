import { afterAll, beforeAll, expect, test } from "bun:test";
import { connectDb, disconnectDb } from "../../src/server/db/client.ts";
import { activitiesCollection, taxDocumentsCollection, toStored } from "../../src/server/db/collections.ts";
import { failInterruptedDocuments } from "../../src/server/pipeline/orchestrator.ts";
import { taxDocumentSchema, type TaxDocument } from "../../src/shared/schemas/document.ts";

const now = "2026-08-19T18:00:00.000Z";
function document(id: string, pipelineStatus: TaxDocument["pipelineStatus"]): TaxDocument {
  return taxDocumentSchema.parse({
    id, pipelineStatus, engagementId: "eng-1", filename: `${id}.pdf`, mimeType: "application/pdf", size: 1,
    storagePath: `data/uploads/${id}.pdf`, uploadedBy: "client", createdAt: now, updatedAt: now,
  });
}

beforeAll(async () => {
  await connectDb();
});
afterAll(disconnectDb);

test("documents cut off mid-pipeline become re-runnable failures; settled ones are untouched", async () => {
  const db = await connectDb();
  await Promise.all([taxDocumentsCollection(db).deleteMany({}), activitiesCollection(db).deleteMany({})]);
  const inFlight = ["received", "quality-review", "classifying", "extracting"] as const;
  const settled = ["needs-review", "trusted", "rejected", "unclassified", "failed"] as const;
  await taxDocumentsCollection(db).insertMany([...inFlight, ...settled].map((status) => toStored(document(status, status))));

  expect(await failInterruptedDocuments(db)).toBe(inFlight.length);

  const stored = await taxDocumentsCollection(db).find({}).toArray();
  for (const row of stored) {
    const wasInFlight = (inFlight as readonly string[]).includes(row._id);
    expect(row.pipelineStatus).toBe(wasInFlight ? "failed" : (row._id as TaxDocument["pipelineStatus"]));
    if (wasInFlight) {
      expect(row.failure?.message).toBe("The app closed before this document was finished. Run it again.");
    }
  }
  expect(await activitiesCollection(db).countDocuments({ action: "document-failed" })).toBe(inFlight.length);
});
