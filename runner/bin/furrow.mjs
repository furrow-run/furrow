#!/usr/bin/env node
// Entry point for `furrow`: lets Node load the TypeScript sources directly, then runs the command.
import { register } from "node:module";
register(new URL("../hooks.mjs", import.meta.url));
process.removeAllListeners("warning");
const { main } = await import("../src/cli.ts");
try {
  await main(process.argv.slice(2));
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
