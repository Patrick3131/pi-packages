import { defineConfig } from "tsup";

export default defineConfig({
  entry: { "melon-data": "src/index.ts" },
  format: ["esm"],
  outExtension: () => ({ js: ".mjs" }),
  target: "node22",
  tsconfig: "tsconfig.json",
  outDir: "dist",
  clean: true,
  dts: true,
  // Pi supplies host peers to extensions; SDK consumers need no host.
  noExternal: ["typebox"],
});
