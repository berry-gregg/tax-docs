import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { resolvePaths } from "../../src/server/paths.ts";

describe("resolvePaths", () => {
  test("development keeps files inside the repository", () => {
    const paths = resolvePaths({ isDesktop: false, projectRoot: "/repo", execPath: "/bin/bun" });

    expect(paths).toEqual({ resourcesDir: "/repo", uploadsDir: "data/uploads" });
  });

  test("the desktop app reads from its install folder and writes to the user's profile", () => {
    const paths = resolvePaths({
      isDesktop: true,
      projectRoot: "/ignored",
      execPath: join("apps", "TaxDocs", "TaxDocs.exe"),
      localAppData: join("profile", "Local"),
    });

    const dataDir = join("profile", "Local", "TaxDocs");
    expect(paths).toEqual({
      resourcesDir: join("apps", "TaxDocs"),
      webRoot: join("apps", "TaxDocs", "web"),
      mongodPath: join("apps", "TaxDocs", "mongod.exe"),
      dataDir,
      uploadsDir: join(dataDir, "uploads"),
    });
  });

  test("an explicit data folder wins, and a desktop build without a profile fails loudly", () => {
    const base = { isDesktop: true, projectRoot: "/r", execPath: join("a", "TaxDocs.exe") };

    expect(resolvePaths({ ...base, dataDirOverride: "custom" }).dataDir).toBe("custom");
    expect(() => resolvePaths(base)).toThrow("LOCALAPPDATA");
  });
});
