import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/melon-data.ts"],
  format: ["esm"],
  target: "node22",
  tsconfig: "tsconfig.melon-data.json",
  outDir: "packages/melon-data/dist",
  clean: true,
  dts: true,
  // Pi supplies host peers to extensions; SDK consumers need no host.
  noExternal: ["typebox"],
});
