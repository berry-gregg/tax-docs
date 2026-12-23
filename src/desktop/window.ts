import { join } from "node:path";
import { config } from "../server/config.ts";

const BROWSERS = [
  join("Microsoft", "Edge", "Application", "msedge.exe"),
  join("Google", "Chrome", "Application", "chrome.exe"),
];

async function findBrowser(): Promise<string | undefined> {
  for (const browser of BROWSERS) {
    for (const dir of config.programDirs) {
      const path = join(dir, browser);
      if (await Bun.file(path).exists()) {
        return path;
      }
    }
  }
  return undefined;
}

/**
 * Opens the app in its own window and resolves when the last window closes. A dedicated browser
 * profile keeps it separate from the user's browsing, and ties the browser process to this app.
 */
export async function openWindow(url: string, dataDir: string): Promise<void> {
  const browser = await findBrowser();
  if (!browser) {
    throw new Error("Microsoft Edge or Google Chrome is needed to show the app window");
  }

  const window = Bun.spawn(
    [
      browser,
      `--app=${url}`,
      `--user-data-dir=${join(dataDir, "window")}`,
      "--window-size=1440,900",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-mode",
      "--disable-sync",
    ],
    { stdin: "ignore", stdout: "ignore", stderr: "ignore" },
  );
  await window.exited;
}
