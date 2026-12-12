// Copied into the isolated consumer after the plain Node import checks.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  DefaultResourceLoader,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
const cwd = process.cwd();
const root = resolve(cwd, "node_modules/@patrick3131/pi-packages");
const { pi } = JSON.parse(readFileSync(resolve(root, "package.json")));
const paths = pi.extensions.map((p) => resolve(root, p));
for (const path of [
  ...paths,
  ...pi.skills,
  ...pi.subagents.agents,
  "packages/pi-work/scaffold/docs/work/AGENTS.md",
]) {
  assert.ok(existsSync(resolve(root, path)), path);
}
for (const name of ["crawl", "scrape", "extract"]) {
  const agent = readFileSync(
    resolve(root, pi.subagents.agents[0], name + ".md"),
    "utf8",
  );
  assert.match(agent, /^tools: crawl, crawl_read$/m);
}
const loader = new DefaultResourceLoader({
  cwd,
  agentDir: cwd,
  settingsManager: SettingsManager.inMemory({ packages: [] }),
  noSkills: true,
  noPromptTemplates: true,
  noThemes: true,
  additionalExtensionPaths: paths,
});
await loader.reload();
const { extensions, errors } = loader.getExtensions();
assert.deepEqual(errors, []);
assert.equal(extensions.length, paths.length);
for (const key of ["tools", "commands"]) {
  const names = extensions.flatMap((e) => [...e[key].keys()]);
  assert.equal(names.length, new Set(names).size);
  for (const name of key === "tools"
    ? ["crawl", "crawl_read", "reddit", "youtube_transcript"]
    : ["tools", "work", "preset", "recap", "overview"])
    assert.ok(names.includes(name), name);
}
console.log("Packed host loaded", paths.length, "extension entries.");
