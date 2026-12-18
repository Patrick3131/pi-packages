// Exercise the shipped files outside the workspace so npm symlinks cannot hide missing dependencies.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readdirSync, readFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const temp = mkdtempSync(join(tmpdir(), "melon-data-package-"));

function pack(directory) {
  // npm 10 can mix prepare output into the JSON stream. Inspect the artifact itself.
  const destination = mkdtempSync(join(temp, "pack-"));
  execFileSync("npm", [
    "pack", "--ignore-scripts", "--silent", "--pack-destination", destination,
  ], { cwd: directory });
  const files = readdirSync(destination).filter(name => name.endsWith(".tgz"));
  assert.equal(files.length, 1);
  return join(destination, files[0]);
}

try {
  execFileSync("npm", ["run", "build:melon-data"], { cwd: root, stdio: "inherit" });
  const toolkit = pack(root);
  const sdk = pack(join(root, "packages", "melon-data"));
  for (const archive of [sdk, toolkit]) {
    const files = execFileSync("tar", ["-tzf", archive], {encoding:"utf8"}).split("\n");
    assert.deepEqual(files.filter(path => /(?:\.test\.ts$|\/\.env|\/configs\/global\/|\/test-utils\.ts$)/.test(path)), []);
  }
  // A sibling toolkit install must never satisfy missing SDK dependencies.
  const standalone = join(temp, "standalone");
  mkdirSync(standalone);
  writeFileSync(join(standalone, "package.json"), '{"private":true,"type":"module"}');
  execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", sdk], {
    cwd: standalone, stdio: "inherit",
  });
  execFileSync(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import * as client from "@melonlabs/melon-data";
    for (const name of ["executeCrawl", "researchReddit", "getYoutubeChannel", "getYoutubeVideo",
      "formatYoutubeChannel", "formatYoutubeVideo"]) assert.equal(typeof client[name], "function", name);
    for (const name of ["redditDefinition", "youtubeChannelDefinition", "youtubeVideoDefinition",
      "adLibrarySearchDefinition"]) assert.ok(client[name].parameters, name);
    const response = await client.researchReddit({action: "search", query: "fixture"}, undefined, {
      env: {DISCOVERY_BASE_URL: "https://fixture.invalid"},
      fetchImpl: async url => {
        assert.equal(new URL(url).hostname, "fixture.invalid");
        return Response.json({schema_version: "reddit.v1", source: "reddit_oauth", posts: []});
      },
    });
    assert.equal(response.structuredContent.status, "ok");
  `], { cwd: standalone, stdio: "inherit" });
  const app = join(temp, "app");
  const agent = join(temp, "example-agent");
  mkdirSync(app);
  mkdirSync(agent);
  writeFileSync(join(agent, "package.json"), JSON.stringify({
    name: "example-agent", version: "1.0.0", type: "module", exports: "./index.js",
    dependencies: { "@melonlabs/melon-data": "file:" + sdk },
  }));
  writeFileSync(join(agent, "index.js"), 'export { executeCrawl } from "@melonlabs/melon-data";');
  writeFileSync(join(app, "package.json"), JSON.stringify({
    private: true, type: "module", dependencies: {
      "example-agent": "file:" + pack(agent),
      "@patrick3131/pi-packages": "file:" + toolkit,
      "pi-packages": "file:" + toolkit,
    },
  }));
  execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], {
    cwd: app, stdio: "inherit",
  });
  writeFileSync(join(app, "check.mts"), `
import assert from "node:assert/strict";
import * as sdk from "@melonlabs/melon-data";
import * as scoped from "@patrick3131/pi-packages/melon-data";
import * as gitAlias from "pi-packages/melon-data";
const input: sdk.AdLibraryParams = { domain: "example.org" };
const compatible: scoped.AdLibraryParams = input;
assert.equal(compatible.domain, "example.org");
assert.deepEqual(Object.keys(scoped), Object.keys(sdk));
assert.deepEqual(Object.keys(gitAlias), Object.keys(sdk));
assert.equal(typeof sdk.executeCrawl, "function");
assert.equal(typeof sdk.adsForAdvertiser, "function");
const result = await sdk.searchSearxng({ query: "test" }, {
  env: { SEARXNG_URL: "https://fixture.invalid" },
  fetchImpl: async (url) => {
    assert.equal(new URL(String(url)).hostname, "fixture.invalid");
    return Response.json({ results: [{ title: "Test", url: "https://example.org" }] });
  },
});
assert.match(result.text, /example\\.org/);
`);
  execFileSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"), "--strict", "--target", "es2022",
    "--module", "nodenext", "--moduleResolution", "nodenext", "check.mts",
  ], { cwd: app, stdio: "inherit" });
  execFileSync(process.execPath, ["check.mjs"], { cwd: app, stdio: "inherit" });
  const result = execFileSync(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import { executeCrawl } from "example-agent";
    assert.equal(typeof executeCrawl, "function");
    await assert.rejects(import("@patrick3131/pi-packages/research"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
    console.log("ok");
  `], { cwd: app, encoding: "utf8" });
  assert.equal(result.trim(), "ok");
  console.log("Melon Data packed consumer checks passed.");
  const shipped = join(app, "node_modules/@patrick3131/pi-packages");
  assert.ok(!existsSync(join(app, "node_modules/@earendil-works/pi-coding-agent")));
  assert.ok(!existsSync(join(app, "node_modules/@earendil-works/pi-tui")));
  execFileSync(process.execPath, ["scripts/prepare-melon-data.mjs"], {cwd:shipped,stdio:"inherit"});
  execFileSync(process.execPath, ["-e", 'require.resolve("parse5")'], {cwd:shipped});
  const host = JSON.parse(readFileSync(join(root,"package.json"))).devDependencies["@earendil-works/pi-coding-agent"];
  execFileSync("npm", ["install","--ignore-scripts","--no-audit","--no-fund","@earendil-works/pi-coding-agent@"+host], {cwd:app,stdio:"inherit"});
  copyFileSync(join(root,"scripts/packed-host.mjs"),join(app,"packed-host.mjs"));
  execFileSync(process.execPath, ["packed-host.mjs"], {cwd:app,stdio:"inherit",env:{...process.env,HOME:app,PI_CODING_AGENT_DIR:app}});
  // A Git install has no prebuilt SDK and no build tools. Use the actual tracked source.
  const checkout = join(temp, "checkout");
  mkdirSync(checkout);
  execFileSync("tar", ["-xf", "-", "-C", checkout], {
    input: execFileSync("git", ["archive", "HEAD"], { cwd: root, maxBuffer: 32 * 1024 * 1024 }),
  });
  execFileSync("npm", ["install", "--omit=dev", "--legacy-peer-deps", "--no-audit", "--no-fund"],
    { cwd: checkout, stdio: "inherit" });
  assert.ok(!existsSync(join(checkout, "packages/melon-data/dist")));
  execFileSync(process.execPath, ["packed-host.mjs", checkout], { cwd: app, stdio: "inherit", env: {...process.env, HOME:app, PI_CODING_AGENT_DIR:app} });
} finally {
  rmSync(temp, { recursive: true, force: true });
}
