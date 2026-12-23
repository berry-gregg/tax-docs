import type { MiddlewareHandler } from "hono";

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]"]);

export function isLoopbackHost(host: string | undefined): boolean {
  if (!host) {
    return false;
  }
  return LOOPBACK_HOSTNAMES.has(host.replace(/:\d+$/, "").toLowerCase());
}

function isLoopbackOrigin(origin: string): boolean {
  try {
    return isLoopbackHost(new URL(origin).host);
  } catch {
    return false; // "null" and malformed origins are never ours.
  }
}

/**
 * Listening on loopback keeps other machines out, but not the pages open in this machine's
 * browser. Checking Host stops DNS rebinding; checking Origin and Sec-Fetch-Site stops another
 * website from posting to, or embedding, the API.
 */
export const localOnly: MiddlewareHandler = async (c, next) => {
  const host = c.req.header("Host");
  const origin = c.req.header("Origin");
  const foreign =
    !isLoopbackHost(host) ||
    (origin !== undefined && !isLoopbackOrigin(origin)) ||
    c.req.header("Sec-Fetch-Site") === "cross-site";

  if (foreign) {
    return c.json({ error: "This app only accepts requests from this computer" }, 403);
  }

  await next();
};
