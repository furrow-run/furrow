import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // The runner starts its own copy of this app next to yours, in its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The world kit lives in ../../sdk, so the build root is the whole Furrow folder.
  turbopack: { root: path.resolve("../..") },
  outputFileTracingRoot: path.resolve("../.."),
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
