/**
 * Builds the Windows app into build/windows: one executable plus the web client, the demo
 * documents, and MongoDB. `packaging/tax-docs.iss` turns that folder into an installer.
 *
 * Usage: bun run build:windows
 */
import { createReadStream } from "node:fs";
import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { $ } from "bun";
import { version } from "../package.json";

const MONGODB_VERSION = "7.0.24";
const MONGODB_NAME = `mongodb-windows-x86_64-${MONGODB_VERSION}`;
/** The folder inside the archive has a different name from the archive. */
const MONGODB_FOLDER = `mongodb-win32-x86_64-windows-${MONGODB_VERSION}`;
const MONGODB_URL = `https://fastdl.mongodb.org/windows/${MONGODB_NAME}.zip`;

/** Must ship with the server, under its license terms. */
const LICENSE_FILES = ["LICENSE-Community.txt", "MPL-2", "THIRD-PARTY-NOTICES"];

/** Microsoft's C++ runtime. mongod.exe needs it, and a new PC does not have it. */
const RUNTIME_FILES = ["msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"];
const VSWHERE = "C:\\Program Files (x86)\\Microsoft Visual Studio\\Installer\\vswhere.exe";

const root = join(import.meta.dir, "..");
const out = join(root, "build", "windows");
const cache = join(root, "build", "cache");

if (process.platform !== "win32") {
  throw new Error("Build the Windows app on Windows: the icon and version details need Windows tools.");
}

/** Official server build, checked against MongoDB's published SHA-256, with its license files. */
async function fetchMongo(): Promise<string> {
  const folder = join(cache, MONGODB_FOLDER);
  if (await Bun.file(join(folder, "bin", "mongod.exe")).exists()) {
    return folder;
  }

  await mkdir(cache, { recursive: true });
  const zip = join(cache, `${MONGODB_NAME}.zip`);
  await $`curl.exe --fail --silent --show-error --location --output ${zip} ${MONGODB_URL}`;
  const expected = (await (await fetch(`${MONGODB_URL}.sha256`)).text()).trim().split(/\s+/)[0]?.toLowerCase();
  const hasher = new Bun.CryptoHasher("sha256");
  for await (const chunk of createReadStream(zip)) {
    hasher.update(chunk as Buffer);
  }
  const actual = hasher.digest("hex");
  if (actual !== expected) {
    throw new Error(`MongoDB download failed its checksum: expected ${expected}, got ${actual}`);
  }

  // Windows' own tar: the one from Git for Windows cannot read zip files.
  const tar = "C:\\Windows\\System32\\tar.exe";
  // Interpolated, so Bun's shell passes the patterns on instead of expanding them.
  const wanted = ["mongod.exe", ...LICENSE_FILES].map((file) => `--include=*/${file}`);
  await $`${tar} -xf ${zip} -C ${cache} ${wanted}`;
  await rm(zip);
  return folder;
}

/** The redistributable copies that come with Visual Studio (or its free Build Tools). */
async function findRuntime(): Promise<string> {
  const pattern = "VC\\Redist\\MSVC\\*\\x64\\Microsoft.VC*.CRT\\vcruntime140_1.dll";
  const found = (await $`${VSWHERE} -latest -products ${"*"} -find ${pattern}`.nothrow().quiet().text()).trim().split(/\r?\n/).at(-1);
  if (!found) {
    throw new Error("Visual Studio with the C++ build tools is needed: it supplies the runtime files MongoDB depends on.");
  }
  return dirname(found);
}

/** Wraps the PNG brand mark in an .ico container. */
async function writeIcon(path: string): Promise<void> {
  const png = new Uint8Array(await Bun.file(join(root, "design-system", "gb-favicon.png")).arrayBuffer());
  const size = new DataView(png.buffer).getUint32(16);
  const header = new DataView(new ArrayBuffer(22));
  header.setUint16(2, 1, true);
  header.setUint16(4, 1, true);
  header.setUint8(6, size % 256);
  header.setUint8(7, size % 256);
  header.setUint16(10, 1, true);
  header.setUint16(12, 32, true);
  header.setUint32(14, png.length, true);
  header.setUint32(18, 22, true);
  await Bun.write(path, new Blob([header.buffer, png]));
}

await rm(out, { recursive: true, force: true });
await mkdir(join(out, "licenses"), { recursive: true });
const icon = join(root, "build", "tax-docs.ico");
await writeIcon(icon);

const [mongo, runtime] = await Promise.all([fetchMongo(), findRuntime(), $`bun run build`.cwd(root).quiet()]);
await cp(join(root, "dist"), join(out, "web"), { recursive: true });
await cp(join(root, "demo-docs"), join(out, "demo-docs"), { recursive: true });
await cp(join(mongo, "bin", "mongod.exe"), join(out, "mongod.exe"));
for (const file of RUNTIME_FILES) {
  await cp(join(runtime, file), join(out, file));
}
for (const file of LICENSE_FILES) {
  await cp(join(mongo, file), join(out, "licenses", `MongoDB-${file}`));
}

await $`bun build --compile --target=bun-windows-x64 --minify --define ${'process.env.TAX_DOCS_DESKTOP="1"'} --no-compile-autoload-dotenv --no-compile-autoload-bunfig --windows-hide-console --windows-icon=${icon} --windows-title=${"Tax Docs"} --windows-description=${"Tax Docs"} --windows-publisher=${"berry-gregg"} --windows-version=${`${version}.0`} --outfile=${join(out, "TaxDocs.exe")} src/desktop/main.ts`.cwd(root);
console.log(`Built ${out}`);
