import { join } from "node:path";
import { resolvePaths } from "./paths.ts";

const DEFAULT_PORT = 3000;
const DEFAULT_MONGODB_DB = "tax_docs";
/** Loopback only: the app has no sign-in, so nothing else on the network may reach it by default. */
const DEFAULT_HOST = "127.0.0.1";

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.length > 0 ? value : undefined;
}

/** Fixed at compile time by `scripts/build-windows.ts` (`--define`), so it must stay a literal read. */
const isDesktop = process.env.TAX_DOCS_DESKTOP === "1";
const nodeEnv = readEnv("NODE_ENV") ?? (isDesktop ? "production" : "development");
const paths = resolvePaths({
  isDesktop,
  projectRoot: join(import.meta.dir, "../.."),
  execPath: process.execPath,
  localAppData: readEnv("LOCALAPPDATA"),
  dataDirOverride: readEnv("TAX_DOCS_DATA_DIR"),
});

export const config = {
  nodeEnv,
  host: readEnv("HOST") ?? DEFAULT_HOST,
  port: Number(readEnv("PORT") ?? DEFAULT_PORT),
  mongodbUri: readEnv("MONGODB_URI"),
  mongodbDbName: readEnv("MONGODB_DB") ?? DEFAULT_MONGODB_DB,
  isDev: nodeEnv === "development",
  openrouterApiKey: readEnv("OPENROUTER_API_KEY"),
  openrouterModel: readEnv("OPENROUTER_MODEL") ?? "google/gemini-3.7-flash",
  resourcesDir: paths.resourcesDir,
  uploadsDir: readEnv("UPLOADS_DIR") ?? paths.uploadsDir,
  webRoot: paths.webRoot,
  mongodPath: paths.mongodPath,
  dataDir: paths.dataDir,
  /** Where Windows installs browsers; the desktop app opens its window with one. */
  programDirs: ["ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"].flatMap((name) => readEnv(name) ?? []),
} as const;
