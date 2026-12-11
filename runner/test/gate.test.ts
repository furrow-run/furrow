import { test } from "node:test";
import assert from "node:assert/strict";
import { main } from "../src/cli.ts";

// Furrow's own test apps and Furrow Bench only run for Furrow's proof runs (FURROW_INTERNAL=1).
test("the test apps and the benchmark are closed to everyone else", async () => {
  const was = process.env.FURROW_INTERNAL;
  process.env.FURROW_INTERNAL = "0";
  try {
    await assert.rejects(main(["run", "--agent", "node x.js", "--tasks", "ledgerly"]), /test apps and Furrow Bench/);
    await assert.rejects(main(["run", "--agent", "node x.js", "--benchmark"]), /test apps and Furrow Bench/);
    await assert.rejects(main(["run", "--agent", "node x.js"]), /Say which plugged-in app/);
    await assert.rejects(main(["run", "--agent", "node x.js", "--tasks", "app_7k2m", "--mode", "pc", "--key", "fk_live_x"]), /PC mode is only for Furrow's own/);
  } finally {
    process.env.FURROW_INTERNAL = was;
  }
});
