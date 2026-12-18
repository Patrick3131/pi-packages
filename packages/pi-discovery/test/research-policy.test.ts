import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext, ExtensionToolContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { readResearchToolSettings, researchRegistry } from "../../pi-shared/src/research-policy.js";

test("readResearchToolSettings ignores malformed values without normalizing exact names", () => {
  for (const value of [undefined, null, [], "bad", 1, {}, { optIn: true }]) {
    const parsed = readResearchToolSettings(value);
    assert.equal(parsed.optIn.size, 0);
  }
  const parsed = readResearchToolSettings({
    optIn: ["ad_library", "ad_library", " ad_library", "AD_LIBRARY", "", "  ", null, 2, "unknown"],
    ignored: ["reddit"],
  });
  assert.deepEqual([...parsed.optIn], ["ad_library", " ad_library", "AD_LIBRARY", "unknown"]);
});

interface Options {
  settings?: unknown; project?: boolean | "invalid"; child?: boolean; pin?: boolean;
  removed?: boolean; disabled?: boolean; defaultActive?: boolean; loader?: boolean;
  researcher?: boolean; preset?: boolean; hasUI?: boolean; name?: string; oldHost?: boolean;
}
function fixture(t: TestContext, options: Options = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "research-policy-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const name = options.name ?? "web_answer";
  if (options.project !== undefined) {
    mkdirSync(join(cwd, ".pi"));
    writeFileSync(join(cwd, ".pi/tools.json"), options.project === "invalid" ? "{" : JSON.stringify({ [name]: options.project }));
  }
  let definition: ToolDefinition<any, any, any>;
  let calls = 0;
  let ready = false;
  const events = new Map<string, (event: unknown, ctx: ExtensionContext) => void>();
  const ctx = {
    cwd, hasUI: options.hasUI ?? false,
    sessionManager: {
      getHeader: () => options.child ? { parentSession: "parent" } : {},
      getBranch: () => options.preset ? [{ type: "custom", customType: "preset-state", data: { name: "local", tools: ["read"] } }] : [],
    }, ui: { confirm: async () => true },
  } as unknown as ExtensionToolContext;
  const pi = {
    getSettings: () => {
      assert.ok(ready, "host settings are unavailable during factory load");
      return { researchTools: options.settings };
    },
    getActiveTools: () => options.loader === false ? [] : ["tool_search"],
    setActiveTools: () => undefined,
    registerTool: (tool: typeof definition) => { definition = tool; },
    on: (name: string, handler: (event: unknown, ctx: ExtensionContext) => void) => events.set(name, handler),
    events: { emit: (_: string, callback: (claimed: boolean) => void) => { if (options.researcher) callback(true); } },
  };
  if (options.oldHost) delete (pi as Partial<typeof pi>).getSettings;
  const argv = process.argv;
  process.argv = [argv[0], argv[1], "--tools", [options.pin ? "+" + name : "", options.removed ? "-" + name : ""].join(",")];
  try {
    const registry = researchRegistry(pi as unknown as ExtensionAPI, () => !!options.disabled);
    registry.registerTool({ name, label: name, description: "Provider summary", parameters: {} as any,
      defaultActive: options.defaultActive ?? false,
      execute: async () => { calls++; return { content: [], details: {} }; },
    });
  } finally { process.argv = argv; }
  ready = true;
  const initial = definition!;
  const refresh = (event = "session_start") => events.get(event)!({}, ctx);
  refresh();
  return { initial, tool: () => definition!, refresh, ctx, calls: () => calls };
}

test("researchRegistry resolution preserves hard denials before every grant", async (t) => {
  const grants = { settings: { optIn: ["web_answer"] }, project: true as const, pin: true };
  for (const [options, reason] of [
    [{ ...grants, disabled: true, removed: true }, "disabled by configuration"],
    [{ ...grants, removed: true }, "excluded by CLI"],
    [{ ...grants, project: false }, "project denial or invalid tools.json"],
    [{ ...grants, project: "invalid" }, "project denial or invalid tools.json"],
    [{ researcher: true, preset: true, settings: { optIn: ["web_answer"] } }, "blocked by the current preset"],
    [{ name: "crawl_interact", settings: { optIn: ["crawl_interact"] } }, "requires interactive approval"],
    [{}, "requires opt-in: /tools enable web_answer"],
  ] as [Options, string][]) {
    const f = fixture(t, options);
    assert.equal(f.tool().exposure, "hidden", reason);
    assert.equal(f.tool().description, `Unavailable (${reason}). Provider summary`);
    await assert.rejects(f.tool().execute("id", {}, undefined, undefined, f.ctx), /unavailable/);
    assert.equal(f.calls(), 0);
  }
});

test("researchRegistry grants permission, not pins, and ignores inherited child opt-ins", (t) => {
  for (const options of [{ project: true }, { settings: { optIn: ["web_answer"] } }, { defaultActive: true }]) {
    const f = fixture(t, options);
    assert.equal(f.tool().exposure, "deferred");
    assert.equal(fixture(t, { ...options, loader: false }).tool().exposure, "direct");
  }
  for (const options of [{ settings: { optIn: ["web_answer"] } }, { project: true }]) {
    assert.equal(fixture(t, { ...options, child: true }).tool().exposure, "hidden");
    assert.equal(fixture(t, { ...options, child: true, pin: true }).tool().exposure, "direct");
    assert.equal(fixture(t, { ...options, child: true, researcher: true }).tool().exposure, "direct");
  }
  for (const settings of [undefined, { optIn: [" WEB_ANSWER", "unknown"] }, { optIn: false }, []]) {
    assert.equal(fixture(t, { settings, defaultActive: true }).tool().exposure, "deferred");
    assert.equal(fixture(t, { settings }).tool().exposure, "hidden");
  }
  assert.equal(fixture(t, { name: "crawl_interact", hasUI: true, loader: false,
    settings: { optIn: ["crawl_interact"] } }).tool().exposure, "model-only");
  assert.equal(fixture(t, { oldHost: true, defaultActive: true }).tool().exposure, "deferred");
  assert.equal(fixture(t, { name: "crawl_interact", hasUI: true, settings: { optIn: ["crawl_interact"] }, disabled: true }).tool().exposure, "hidden");
});

test("researchRegistry refresh reads settings without granting context-less opt-ins; ordinary presets still gate execution", async (t) => {
  const f = fixture(t, { settings: { optIn: ["web_answer"] }, preset: true });
  assert.equal(f.initial.exposure, "hidden");
  assert.equal(f.tool().exposure, "deferred");
  await assert.rejects(f.tool().execute("id", {}, undefined, undefined, f.ctx), /unavailable/);
  f.refresh("session_tree");
  assert.equal(f.tool().exposure, "deferred");
});
