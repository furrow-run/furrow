#!/usr/bin/env node
// Entry point of the built `furrow` command (dist/furrow.mjs). bin/furrow.mjs does the same from the TypeScript.
import { main } from "./cli.ts";

process.removeAllListeners("warning");
try {
  await main(process.argv.slice(2));
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
