// Lets the tests import the world's code directly: "@/x" → src/x.ts, "@furrow/world" → the kit in ../../sdk,
// and imports without an extension get ".ts".
import { register } from "node:module";
register(new URL("./resolve-hooks.mjs", import.meta.url));
