import { config } from "./config.ts";
import { startServer } from "./start.ts";

const server = await startServer({ port: config.port });

console.log(`API running at http://${config.host}:${server.port}`);
