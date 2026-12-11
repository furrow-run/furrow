// Starts the fake agent with plain `node <this file>` (no flags), for commands copied from the dashboard in tests.
import { register } from "node:module";
register(new URL("../hooks.mjs", import.meta.url));
process.removeAllListeners("warning");
await import("./fake-agent.ts");
