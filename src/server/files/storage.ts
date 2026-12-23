import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { config } from "../config.ts";

export async function saveUploadedFile(documentId: string, bytes: Uint8Array): Promise<string> {
  const storagePath = `${config.uploadsDir}/${documentId}.pdf`;
  await mkdir(config.uploadsDir, { recursive: true });
  await writeFile(storagePath, bytes);
  return storagePath;
}

/** Seeded documents point at the tracked `demo-docs/` pack, which ships with the app rather than with uploads. */
export function resolveStoragePath(storagePath: string): string {
  return storagePath.startsWith("demo-docs/") ? join(config.resourcesDir, storagePath) : storagePath;
}

export async function readStoredFile(storagePath: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(resolveStoragePath(storagePath)));
}
