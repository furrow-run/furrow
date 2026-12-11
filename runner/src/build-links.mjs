// A Next build reaches its server-only packages (like PGlite) through links in <build>/node_modules. npm leaves
// those out of the package, so the build lists them (links.json) and the runner puts them back before starting.
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// After a build: write down every link as { link, pkg }.
export function recordLinks(build) {
  const root = join(build, "node_modules");
  const links = [];
  const walk = (d, rel) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (lstatSync(p).isSymbolicLink()) {
        const pkg = JSON.parse(readFileSync(join(p, "package.json"), "utf8")).name;
        links.push({ link: `${rel}${e}`, pkg });
      } else if (e.startsWith("@")) walk(p, `${rel}${e}/`);
    }
  };
  walk(root, "");
  writeFileSync(join(build, "links.json"), JSON.stringify(links));
}

// Before starting: make any missing link point at the package as installed next to the app.
export function restoreLinks(app, build) {
  const file = join(build, "links.json");
  if (!existsSync(file)) return;
  for (const { link, pkg } of JSON.parse(readFileSync(file, "utf8"))) {
    const at = join(build, "node_modules", link);
    if (existsSync(at)) continue;
    mkdirSync(dirname(at), { recursive: true });
    symlinkSync(packageDir(app, pkg), at, "junction");
  }
}

// The package's folder: the first node_modules/<pkg> on the way up from the app, as Node itself looks.
function packageDir(app, pkg) {
  for (let d = app; ; d = dirname(d)) {
    const p = join(d, "node_modules", pkg);
    if (existsSync(join(p, "package.json"))) return p;
    if (dirname(d) === d) throw new Error(`Couldn't find ${pkg} for ${app}.`);
  }
}
