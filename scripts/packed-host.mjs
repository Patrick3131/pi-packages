// Copied into the isolated consumer after the plain Node import checks.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  DefaultResourceLoader,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
const cwd = process.cwd();
const root = process.argv[2] ?? resolve(cwd, "node_modules/@patrick3131/pi-packages");
const { pi, peerDependencies } = JSON.parse(readFileSync(resolve(root, "package.json")));
assert.equal(peerDependencies?.typebox, "*", "Pi supplies TypeBox to extensions");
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
  // Loading individual files skips Pi's package manifest diagnostics.
  settingsManager: SettingsManager.inMemory({ packages: [root] }),
  noPromptTemplates: true,
  noThemes: true,
});
await loader.reload();
const skills = loader.getSkills().skills.map(skill => skill.name);
for (const name of ["implement-tdd-review-runner", "plan-and-implement-runner", "task-and-plan-routing", "work-note-cleanup"])
  assert.equal(skills.filter(skill => skill === name).length, 1, name);
const { extensions, errors, warnings } = loader.getExtensions();
assert.deepEqual(errors, []);
assert.deepEqual(warnings, []);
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
