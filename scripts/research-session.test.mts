import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createAgentSession,
  createCodemodeExtension,
  createToolSearchExtension,
  DefaultResourceLoader,
  ModelRuntime,
  parseFrontmatter,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import discovery from "../packages/pi-discovery/src/index.ts";
import crawl from "../packages/pi-crawl4ai/src/index.ts";
import toolkit from "../packages/pi-toolkit/src/features/tools/index.ts";

// Do not inherit machine-specific feature flags, private service URLs or a direct profile.
for (const name of Object.keys(process.env)) {
  if (/^(DISCOVERY_|SEARXNG_|CRAWL4AI_|PI_RESEARCH_PROFILE)/.test(name))
    delete process.env[name];
}
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
async function start(
  t,
  loaders: string[],
  prefs = {},
  manager?: SessionManager,
  tools?: string[],
  interactive = false,
  additionalExtensionPaths: string[] = [],
  interactionEnabled = interactive,
  settings = {},
) {
  const cwd = mkdtempSync(join(tmpdir(), "pi-research-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, ".pi"));
  writeFileSync(join(cwd, ".pi/tools.json"), JSON.stringify(prefs));
  process.env.HOME = cwd;
  process.env.CRAWL4AI_INTERACTION_ENABLED = interactionEnabled ? "1" : "0";
  writeFileSync(
    join(cwd, "auth.json"),
    JSON.stringify({ openai: { type: "api_key", key: "offline-fixture" } }),
  );
  const loader = new DefaultResourceLoader({
    cwd,
    agentDir: cwd,
    noSkills: true,
    noPromptTemplates: true,
    noThemes: true,
    additionalExtensionPaths,
    extensionFactories: [
      createCodemodeExtension(),
      createToolSearchExtension(),
      crawl,
      discovery,
      toolkit,
    ],
  });
  await loader.reload();
  const runtime = await ModelRuntime.create({
    authPath: join(cwd, "auth.json"),
    modelsPath: null,
    modelsStorePath: join(cwd, "models-store.json"),
    refreshOnCreate: false,
  });
  const { session } = await createAgentSession({
    cwd,
    agentDir: cwd,
    tools,
    resourceLoader: loader,
    modelRuntime: runtime,
    model: runtime.getModel("openai", "gpt-6.1-sol"),
    sessionManager: manager ?? SessionManager.inMemory(cwd),
    settingsManager: SettingsManager.inMemory({
      ...settings,
      defaultTools: loaders.map((n) => "+" + n),
    }),
  });
  t.after(() => session.dispose());
  await session.bindExtensions(interactive ? { uiContext: { confirm: async () => false } } : {});
  return session;
}
function measure(s) {
  const tools = s.agent.state.tools.map(
    ({ name, description, parameters }) => ({ name, description, parameters }),
  );
  const research = tools.filter((t) =>
    /^(crawl|youtube_|reddit|web_|amazon_|ad_library|social_)/.test(t.name),
  );
  return {
    active: tools.map((t) => t.name),
    research: bytes(research) - 2,
    all: bytes(tools),
    prompt: Buffer.byteLength(s.systemPrompt),
  };
}
test("general session declaration budget and direct fallback", async (t) => {
  for (const loaders of [
    ["tool_search", "codemode"],
    ["codemode"],
    ["tool_search"],
    [],
  ]) {
    const s = await start(t, loaders);
    const m = measure(s);
    console.log(loaders, m);
    if (loaders.length) {
      assert.equal(m.research, 0);
      assert.ok(m.all < 22352 - 17350 * 0.8);
    } else assert.ok(m.active.includes("crawl") && m.active.includes("reddit"));
  }
});

import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import {
  searchResponse,
  segmentResponse,
  textResponse,
} from "../packages/pi-discovery/test/youtube-fixtures.ts";
import { readFileSync } from "node:fs";

test("the two standalone packages enforce the same research policy", () => {
  const policy = (name) =>
    readFileSync(
      new URL(
        "../packages/pi-" + name + "/src/research-policy.ts",
        import.meta.url,
      ),
      "utf8",
    );
  assert.equal(policy("crawl4ai"), policy("discovery"));
});

function script(session, calls) {
  const snapshots = [];
  session.agent.streamFunction = (model) => {
    const stream = createAssistantMessageEventStream();
    snapshots.push(measure(session));
    const call = calls.shift();
    const message = {
      role: "assistant",
      api: model.api,
      provider: model.provider,
      model: model.id,
      content: call
        ? [
            {
              type: "toolCall",
              id: "act" + snapshots.length,
              name: call[0],
              arguments: call[1],
            },
          ]
        : [{ type: "text", text: "Done" }],
      stopReason: call ? "toolUse" : "stop",
      timestamp: Date.now(),
      usage: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
      },
    };
    stream.push({ type: "start", partial: message });
    stream.push({ type: "done", reason: message.stopReason, message });
    stream.end();
    return stream;
  };
  return snapshots;
}
test("native search declares just the requested name and persists on the branch", async (t) => {
  const s = await start(t, ["tool_search"]);
  script(s, []);
  await s.prompt("Coding only");
  const sibling = s.sessionManager.getLeafId();
  const frames = script(s, [
    ["tool_search", { query: "crawl_read", limit: 1 }],
  ]);
  await s.prompt("Read a saved crawl");
  assert.equal(frames.length, 2, JSON.stringify(s.messages).slice(-600));
  assert.deepEqual(
    frames[1].active.filter((n) => !frames[0].active.includes(n)),
    ["crawl_read"],
  );
  await s.prompt("Follow up");
  assert.ok(frames.at(-1).active.includes("crawl_read"));
  const leaf = s.sessionManager.getLeafId();
  const resumed = await start(t, ["tool_search"], {}, s.sessionManager);
  assert.ok(resumed.getActiveToolNames().includes("crawl_read"));
  await s.navigateTree(sibling, { summarize: false });
  assert.ok(!s.getActiveToolNames().includes("crawl_read"));
  await s.navigateTree(leaf, { summarize: false });
  assert.ok(s.getActiveToolNames().includes("crawl_read"));
  s.sessionManager.createBranchedSession(leaf);
  const fork = await start(t, ["tool_search"], {}, s.sessionManager);
  assert.ok(fork.getActiveToolNames().includes("crawl_read"));
  await s.reload();
  assert.ok(s.getActiveToolNames().includes("crawl_read"));
});
test("codemode composes saved crawl and transcript without declaring or refetching", async (t) => {
  const s = await start(t, ["codemode"]);
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    if (String(url).includes("youtube"))
      return Response.json(
        String(url).includes("transcript") ? textResponse : searchResponse,
      );
    return Response.json({
      success: true,
      results: [
        {
          success: true,
          url: "https://example.org",
          markdown: "# Source\n\nUseful evidence.",
        },
      ],
    });
  });
  const frames = script(s, [
    [
      "codemode",
      {
        code: `
    const page = await tools.crawl({urls:["https://example.org"]});
    const manifest = await tools.crawl_read(page.nextCall);
    const videos = await tools.youtube_search({query:"python 3.13"});
    const transcript = await tools.youtube_transcript({video_id:videos.response.results[0].video_id});
    return [manifest.text, transcript.response.text];
  `,
      },
    ],
  ]);
  await s.prompt("Research");
  const result = s.messages.find(
    (m) => m.role === "toolResult" && m.toolName === "codemode",
  );
  assert.match(JSON.stringify(result?.content ?? null), /Hello and welcome/);
  assert.match(JSON.stringify(result.content), /example.org/);
  assert.equal(requests.length, 3);
  assert.ok(frames.every((m) => !m.research));
});

test("hard denies survive explicit activation, nested execution and stale selection", async (t) => {
  process.env.DISCOVERY_YOUTUBE_ENABLED = "0";
  const s = await start(t, ["tool_search", "codemode"], {
    crawl: false,
    youtube_search: true,
  });
  delete process.env.DISCOVERY_YOUTUBE_ENABLED;
  const denied = ["crawl", "youtube_search", "ad_library"];
  for (const name of denied)
    assert.equal(
      s.getAllTools().find((d) => d.name === name)?.exposure,
      "hidden",
    );
  s.setActiveToolsByName([...s.getActiveToolNames(), ...denied]);
  assert.ok(!s.getActiveToolNames().some((n) => denied.includes(n)));
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => {
    requests++;
    throw new Error("forbidden");
  });
  s.sessionManager.appendCustomEntry("preset-state", {
    name: "plan",
    tools: ["read"],
  });
  script(s, [
    ["tool_search", { query: "youtube_search", limit: 1 }],
    [
      "codemode",
      {
        code: `
    for (const [name,args] of [["crawl",{urls:["https://example.org"]}],["youtube_search",{query:"q"}],["reddit",{action:"search",query:"q"}]]) {
      try { await tools[name](args); } catch { text("blocked "+name); }
    }
  `,
      },
    ],
  ]);
  await s.prompt("Denied calls");
  assert.equal(requests, 0);
  assert.ok(!s.getActiveToolNames().includes("youtube_search"));
  assert.match(
    JSON.stringify(
      s.messages.filter((m) => m.role === "toolResult").map((m) => m.content),
    ),
    /blocked reddit/,
  );
});

test("specialist allowlist excludes unrelated definitions and honors direct pins", async (t) => {
  const s = await start(t, [], {}, undefined, ["crawl", "crawl_read"]);
  assert.deepEqual(s.getActiveToolNames().sort(), ["crawl", "crawl_read"]);
  assert.ok(!s.getAllTools().some((t) => t.name === "reddit"));
});

test("saved research settings never preload schemas on startup, reload or resume", async (t) => {
  const names = ["crawl", "crawl_read", "crawl_interact", "web_answer", "web_search_searxng", "ad_library"];
  const prefs = Object.fromEntries(names.map(name => [name, true]));
  process.env.PI_RESEARCH_PROFILE = "direct"; // obsolete
  t.after(() => { delete process.env.PI_RESEARCH_PROFILE; });
  for (const loaders of [["codemode"], ["tool_search"], ["codemode", "tool_search"]]) {
    const s = await start(t, loaders, prefs, undefined, undefined, true);
    for (const name of names)
      assert.equal(s.getAllTools().find(d => d.name === name)?.exposure, "deferred", name);
    assert.equal(measure(s).research, 0);
    s.setActiveToolsByName([...s.getActiveToolNames(), ...names]);
    assert.ok(measure(s).research > 0);
    await s.reload();
    assert.equal(measure(s).research, 0);
    s.setActiveToolsByName([...s.getActiveToolNames(), ...names]);
    script(s, []);
    await s.prompt("Old session with direct pins");
    const resumed = await start(t, loaders, prefs, s.sessionManager, undefined, true);
    assert.equal(measure(resumed).research, 0);
  }
});

test("matched offline workflow trials, direct and deferred", async (t) => {
  process.env.DISCOVERY_WEB_ANSWER_ENABLED = "1";
  process.env.DISCOVERY_WEB_SEARCH_ENABLED = "1";
  const url = "https://example.org/";
  let requests = 0;
  let first = 0;
  t.mock.method(globalThis, "fetch", async (input) => {
    requests++;
    first ||= performance.now();
    const path = new URL(String(input)).pathname;
    if (path.endsWith("web-answer"))
      return Response.json({
        id: "1",
        query: "q",
        answer: "Verified [reference](" + url + ")",
        provider: "codex_cli",
        model: "fixture",
        source_type: "search_results",
        sources: [{ url }],
        searches: [],
        gaps: [],
        timings: { queue_ms: 0, agent_ms: 1, total_ms: 1 },
      });
    if (path.endsWith("crawl"))
      return Response.json({
        success: true,
        results: [
          { success: true, url, markdown: "# Evidence\n\nUseful content." },
        ],
      });
    return Response.json({ results: [{ title: "Source", url }] });
  });
  for (const profile of ["direct", "auto"]) {
    for (let i = 0; i < 3; i++) {
      const session = await start(t, ["tool_search", "codemode"]);
      // Simulate the old eager profile only in this offline comparison.
      if (profile === "direct") session.setActiveToolsByName([
        ...session.getActiveToolNames(),
        ...session.getAllTools().filter(t => t.exposure === "deferred").map(t => t.name),
      ]);
      const calls = [];
      const use = (name, args) => {
        if (profile === "auto")
          calls.push(["tool_search", { query: name, limit: 1 }]);
        calls.push([name, args]);
      };
      use("web_answer", { query: "q" });
      use("web_search_searxng", { query: "q" });
      use("crawl", { urls: [url] });
      if (profile === "auto")
        calls.push(["tool_search", { query: "crawl_read", limit: 1 }]);
      const frames = script(session, calls);
      const begin = performance.now();
      requests = first = 0;
      await session.prompt("Research and save");
      const results = () =>
        session.messages.filter((m) => m.role === "toolResult");
      const saved = results().find((m) => m.toolName === "crawl");
      assert.ok(saved?.details?.manifestPath, JSON.stringify(saved?.content));
      calls.push(["crawl_read", { path: saved.details.manifestPath }]);
      await session.prompt("Read the saved manifest");
      assert.equal(requests, 3);
      assert.ok(
        results().every((m) => !m.isError),
        JSON.stringify(results().map((m) => m.content)).slice(0, 800),
      );
      assert.match(JSON.stringify(results().at(-1).content), /example.org/);
      console.log("Trial", profile, {
        cold: frames[0],
        warm: frames.at(-1),
        turns: frames.length,
        calls: results().length,
        dispatchMs: Math.round(first - begin),
        completedMs: Math.round(performance.now() - begin),
      });
    }
  }
});

test("interaction refuses headless and declined calls before browser access", async (t) => {
  const { researchRegistry } = await import("../packages/pi-crawl4ai/src/research-policy.ts");
  const cwd = mkdtempSync(join(tmpdir(), "pi-approval-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  let calls = 0;
  let confirmations = 0;
  let start, tool;
  const registry = researchRegistry({
    getSettings: () => ({}),
    registerTool(def) { tool = def; },
    on(_, cb) { start = cb; },
    getActiveTools: () => ["codemode"],
  }, () => false);
  registry.registerTool({ name: "crawl_interact", execute() { calls++; } });
  for (const hasUI of [false, true]) {
    const ctx = { cwd, hasUI, sessionManager: { getBranch: () => [] },
      ui: { confirm() { confirmations++; return false; } } };
    start({}, ctx);
    await assert.rejects(tool.execute("id", {}, undefined, undefined, ctx), /approval|unavailable/);
  }
  assert.equal(confirmations, 1);
  assert.equal(calls, 0);
});


import { researchRegistry } from "../packages/pi-discovery/src/research-policy.ts";
import { hiddenToolReason, toolStatus } from "../packages/pi-toolkit/src/features/tools/format.ts";

test("real policy definitions agree with toolkit hidden reason reporting", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "research-reasons-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, ".pi"));
  const cases = [
    { disabled: true, reason: "disabled by configuration", kind: "denied", status: "denied by configuration" },
    { removed: true, reason: "excluded by CLI", kind: "denied", status: "denied by CLI" },
    { project: false, reason: "project denial or invalid tools.json", kind: "denied", status: "denied by project" },
    { preset: true, reason: "blocked by the current preset", kind: "denied", status: "denied by preset" },
    { name: "crawl_interact", reason: "requires interactive approval", kind: "approval", status: "requires interactive approval" },
    { reason: "requires opt-in: /tools enable web_answer", kind: "opt-in", status: "not enabled (opt-in available)" },
  ];
  for (const c of cases) {
    const name = c.name ?? "web_answer";
    writeFileSync(join(cwd, ".pi/tools.json"), JSON.stringify(c.project === false ? { [name]: false } : {}));
    let definition, refresh;
    const argv = process.argv;
    process.argv = [argv[0], argv[1], ...(c.removed ? ["--tools=-" + name] : [])];
    try {
      const registry = researchRegistry({
        getActiveTools: () => ["tool_search"],
        registerTool: tool => { definition = tool; },
        on: (_, cb) => { refresh = cb; },
        events: { emit: (_, cb) => { if (c.preset) cb(true); } },
      }, () => !!c.disabled);
      registry.registerTool({ name, description: "Summary", defaultActive: false, execute() {} });
    } finally { process.argv = argv; }
    refresh({}, { cwd, hasUI: false, sessionManager: { getHeader: () => ({}), getBranch: () => c.preset
      ? [{ type: "custom", customType: "preset-state", data: { name: "local", tools: [] } }] : [] } });
    const parsed = hiddenToolReason(definition);
    assert.equal(parsed?.reason, c.reason);
    assert.equal(parsed?.kind, c.kind);
    assert.equal(toolStatus(definition), c.status);
    if (c.kind === "opt-in") assert.equal(parsed?.command, "/tools enable " + name);
  }
});

test("host effective research settings replace arrays, honor trust, and return isolated copies", () => {
  const global = { researchTools: { optIn: ["ad_library"] } };
  const merged = (project, trusted = true) => SettingsManager.fromStorage({
    withLock(scope, fn) { fn(JSON.stringify(scope === "global" ? global : project)); },
  }, { projectTrusted: trusted });
  assert.deepEqual(merged({}).getSettings().researchTools, global.researchTools);
  const manager = merged({ researchTools: { optIn: [] } });
  assert.deepEqual(manager.getSettings().researchTools, { optIn: [] });
  manager.getSettings().researchTools.optIn.push("reddit");
  assert.deepEqual(manager.getSettings().researchTools.optIn, []);
  assert.deepEqual(merged({ researchTools: { optIn: ["reddit"] } }).getSettings().researchTools.optIn, ["reddit"]);
  assert.deepEqual(merged({ researchTools: { optIn: [] } }, false).getSettings().researchTools, global.researchTools);
});

test("settings-only permission stays on demand across search and reload", async (t) => {
  const settings = { researchTools: { optIn: ["web_search_searxng"] } };
  const s = await start(t, ["tool_search", "codemode"], {},
    undefined, undefined, false, [], false, settings);
  assert.equal(s.getAllTools().find(d => d.name === "web_search_searxng")?.exposure, "deferred");
  assert.ok(!s.getActiveToolNames().includes("web_search_searxng"));
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => { requests++; throw new Error("No network expected"); });
  script(s, [
    ["tool_search", { query: "web_search_searxng", limit: 1 }],
  ]);
  await s.prompt("Inspect settings availability");
  assert.ok(s.getActiveToolNames().includes("web_search_searxng"));
  assert.equal(requests, 0);
  await s.reload();
  assert.ok(s.getActiveToolNames().includes("web_search_searxng"));
});
