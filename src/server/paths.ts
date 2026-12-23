import { dirname, join } from "node:path";

export type AppPaths = {
  /** Read-only files shipped with the app (the `demo-docs/` pack). */
  resourcesDir: string;
  uploadsDir: string;
  /** Built client served by the API. Unset in development, where Vite serves it. */
  webRoot?: string;
  /** Bundled database executable. Unset outside the desktop app. */
  mongodPath?: string;
  /** Per-user folder for the database, uploads, and logs. Unset outside the desktop app. */
  dataDir?: string;
};

/** The one place that knows where files live in a checkout versus an installed desktop app. */
export function resolvePaths(input: {
  isDesktop: boolean;
  projectRoot: string;
  execPath: string;
  localAppData?: string;
  dataDirOverride?: string;
}): AppPaths {
  if (!input.isDesktop) {
    return { resourcesDir: input.projectRoot, uploadsDir: "data/uploads" };
  }

  const dataDir = input.dataDirOverride ?? (input.localAppData ? join(input.localAppData, "TaxDocs") : undefined);
  if (!dataDir) {
    throw new Error("Cannot find a folder for app data: LOCALAPPDATA is not set");
  }

  const resourcesDir = dirname(input.execPath);
  return {
    resourcesDir,
    webRoot: join(resourcesDir, "web"),
    mongodPath: join(resourcesDir, "mongod.exe"),
    dataDir,
    uploadsDir: join(dataDir, "uploads"),
  };
}
