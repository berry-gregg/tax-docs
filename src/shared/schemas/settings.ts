import { z } from "zod";

/** Where the active OpenRouter key comes from. The key itself never leaves the server. */
export const aiSettingsSchema = z.object({
  keySource: z.enum(["environment", "saved", "none"]),
  model: z.string().min(1),
});

export type AiSettings = z.infer<typeof aiSettingsSchema>;

export const saveApiKeyInputSchema = z.object({
  apiKey: z
    .string()
    .trim()
    .regex(/^\S{20,200}$/, "Enter the full key, with no spaces"),
});
