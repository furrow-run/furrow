// `import { run } from "furrow"`: lets Node load the runner's TypeScript, then hands over its API.
import { register } from "node:module";
register(new URL("./hooks.mjs", import.meta.url));
const api = await import("./src/api.ts");
export const { run, runs, show, exportFiles } = api;
