import { Hono } from "hono";
import { extname, resolve, sep } from "node:path";

/**
 * Serves the built client next to the API. Client-side routes have no file extension and get the
 * page; a missing asset is a real 404 rather than HTML a script tag would choke on.
 */
export function createWebRoutes(webRoot: string): Hono {
  const root = resolve(webRoot);
  const routes = new Hono();

  routes.get("*", async (c) => {
    if (c.req.path.startsWith("/api/")) {
      return c.notFound();
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(c.req.path);
    } catch {
      return c.notFound();
    }

    const target = resolve(root, `.${pathname}`);
    if (target !== root && !target.startsWith(root + sep)) {
      return c.notFound();
    }

    const isPage = extname(pathname) === "";
    const file = Bun.file(isPage ? resolve(root, "index.html") : target);
    return (await file.exists()) ? new Response(file) : c.notFound();
  });

  return routes;
}
