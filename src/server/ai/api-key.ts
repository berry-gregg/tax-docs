import type { AiSettings } from "../../shared/schemas/settings.ts";
import { config } from "../config.ts";

/** Where a key added in Settings is kept. Production uses the operating system's credential store. */
export type KeyStore = {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
  delete(): Promise<void>;
};

export type ApiKeys = {
  resolve(): Promise<string | undefined>;
  source(): Promise<AiSettings["keySource"]>;
  save(value: string): Promise<void>;
  remove(): Promise<void>;
};

const CREDENTIAL = { service: "Tax Docs", name: "openrouter-api-key" } as const;

/** Windows Credential Manager, macOS Keychain, or Linux libsecret, through Bun. */
const systemKeyStore: KeyStore = {
  get: () => Bun.secrets.get(CREDENTIAL),
  set: (value) => Bun.secrets.set({ ...CREDENTIAL, value }),
  delete: async () => {
    await Bun.secrets.delete(CREDENTIAL);
  },
};

/** An environment key always wins, so a developer's `.env.local` is never shadowed by a saved one. */
export function createApiKeys(
  opts: { envKey: string | undefined; store: KeyStore } = {
    envKey: config.openrouterApiKey,
    store: systemKeyStore,
  },
): ApiKeys {
  return {
    async resolve() {
      return opts.envKey ?? (await opts.store.get()) ?? undefined;
    },
    async source() {
      if (opts.envKey) {
        return "environment";
      }
      return (await opts.store.get()) ? "saved" : "none";
    },
    save: (value) => opts.store.set(value),
    remove: () => opts.store.delete(),
  };
}
