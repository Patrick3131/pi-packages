import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import type { TSchema } from "typebox";
import { Check } from "typebox/value";
import { registerAdLibrary } from "../src/features/ad-library/tools.js";

type Tool = {
  name: string;
  parameters: TSchema;
  outputSchema: TSchema;
  execute(id: string, input: unknown, signal: undefined, update: undefined, ctx: unknown): Promise<AgentToolResult<unknown>>;
};
type RecoveryMessage = { message: { content: string; details: { receipts: string[] }; customType: string } };
type Hook = (event: unknown, ctx: unknown) => Promise<RecoveryMessage | undefined>;

async function project(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "pi-batch-tool-"));
  const old = process.env.PI_CODING_AGENT_DIR;
  process.env.PI_CODING_AGENT_DIR = dir;
  t.after(async () => {
    if (old === undefined) delete process.env.PI_CODING_AGENT_DIR;
    else process.env.PI_CODING_AGENT_DIR = old;
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

function host(cwd: string, id = "session-a", active = true) {
  const tools: Tool[] = [];
  const hooks = new Map<string, Hook>();
  const entries: unknown[] = [];
  registerAdLibrary({
    registerTool: (tool: Tool) => tools.push(tool),
    on: (event: string, hook: Hook) => hooks.set(event, hook),
    getActiveTools: () => active ? ["ad_library"] : [],
  } as never);
  assert.deepEqual(tools.map(tool => tool.name), ["ad_library"]);
  const tool = tools[0];
  const ctx = { cwd, sessionManager: {
    getSessionId: () => id, getSessionFile: () => join(cwd, id + ".jsonl"),
    getEntries: () => entries, getBranch: () => entries,
  } };
  return {
    tool, entries,
    call: (params: unknown, operation = "tool-call") => tool.execute(operation, params, undefined, undefined, ctx),
    prompt: () => hooks.get("before_agent_start")!({}, ctx),
    end: (messages: unknown[]) => hooks.get("agent_end")!({ messages }, ctx),
  };
}

const items = [{ platform: "meta", domain: "example.test" }];
const receipt = "r_6a5fcfc1";
const path = "/v1/ad-library/batches";

function admission() {
  return { schema_version: "ad_library_batch.v1", batch_id: receipt, deadline: new Date(Date.now()+300000).toISOString(),
    expiry: new Date(Date.now()+1200000).toISOString(), items: 1, status: "pending" };
}

function output(tool: Tool, result: AgentToolResult<unknown>, privateKey?: string) {
  assert.ok(Check(tool.outputSchema, result.structuredContent));
  assert.deepEqual(result.details, result.structuredContent);
  assert.doesNotMatch(JSON.stringify(result), /submission_key|idempotency-key|secret-upstream-body/i);
  if (privateKey) assert.ok(!JSON.stringify(result).includes(privateKey));
  return result.structuredContent;
}

test("registered tool recovers the first POST and reads its receipt from a different session", async t => {
  const cwd = await project(t);
  const a = host(cwd), ack = admission(), requests: string[] = [];
  let key = "";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const route = new URL(url).pathname;
    requests.push(`${init.method} ${route}`);
    const headers = new Headers(init.headers);
    if (init.method === "POST") {
      key = headers.get("Idempotency-Key") ?? "";
      assert.match(key, /^[\da-f-]{36}$/);
      throw new Error("reply lost");
    }
    if (route === path + "/by-key") {
      assert.equal(headers.get("Idempotency-Key"), key);
      return Response.json(ack);
    }
    assert.equal(route, path + "/receipt");
    assert.equal(headers.get("Batch-Receipt"), receipt);
    return Response.json({
      schema_version: ack.schema_version, batch_id: receipt, deadline: ack.deadline, expiry: ack.expiry, status: "pending",
      counts: { items: 1, finished: 0, failed: 0 }, rows: [{
        position: 0, status: "pending", platform: "meta", selector: { type: "domain", value: "example.test" },
        country: "US", filters: { active_only: true }, outcome: null, identity: null, coverage: null, verified_empty: null, findings: null,
      }],
    });
  });
  assert.equal(Reflect.get(a.tool.parameters, "type"), "object");
  assert.ok(Check(a.tool.parameters, { items }));
  const submitted = await a.call({ items });
  assert.deepEqual(output(a.tool, submitted, key), { status: "accepted", receipt, expires_at: ack.expiry });
  const result = await host(cwd, "b").call({ receipt });
  assert.ok(Check(a.tool.parameters, { receipt }));
  assert.match(JSON.stringify(output(a.tool, result, key)), /in_progress/);
  assert.match(JSON.stringify(result.content), /example\.test/);
  assert.deepEqual(requests, [`POST ${path}`, `GET ${path}/by-key`, `GET ${path}/receipt`]);
});

test("interrupted submission is recovered on the next project prompt, acknowledged after session persistence", async t => {
  const cwd = await project(t), ack = admission();
  const original = host(cwd);
  let committed = false, posts = 0, reads = 0, key = "";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (init.method === "POST") {
      ++posts;
      key = new Headers(init.headers).get("Idempotency-Key")!;
      throw new Error("secret-upstream-body");
    }
    ++reads;
    assert.equal(new URL(url).pathname, path + "/by-key");
    assert.equal(new Headers(init.headers).get("Idempotency-Key"), key);
    return committed ? Response.json(ack) : new Response(null, { status: 404 });
  });
  const unresolved = await original.call({ items });
  assert.deepEqual(output(original.tool, unresolved, key), { status: "error", error: { code: "submission_unconfirmed" } });
  assert.equal(posts, 1);
  assert.equal(reads, 3);

  committed = true;
  assert.equal(await host(cwd, "other", false).prompt(), undefined);
  assert.equal(await host(join(cwd, "unrelated-project")).prompt(), undefined);
  assert.equal(reads, 3);
  const fresh = host(cwd, "fresh"), recovered = await fresh.prompt();
  assert.ok(recovered);
  assert.deepEqual(recovered.message.details.receipts, [receipt]);
  assert.ok(!JSON.stringify(recovered).includes(key));
  assert.equal(reads, 4);

  // The host can die between delivery and persisting this custom message.
  await fresh.end([{ role: "custom", ...recovered.message }]);
  assert.deepEqual((await host(cwd, "restart").prompt())?.message.details.receipts, [receipt]);
  fresh.entries.push({ type: "custom_message", ...recovered.message });
  await fresh.end([{ role: "custom", ...recovered.message }]);
  assert.equal(await host(cwd, "later").prompt(), undefined);
  assert.equal(posts, 1);
  assert.equal(reads, 4);
});

test("a normally persisted tool result suppresses recovery announcements on restart", async t => {
  const cwd = await project(t), a = host(cwd), ack = admission();
  const network = t.mock.method(globalThis, "fetch", async () => Response.json(ack, { status: 202 }));
  const returned = await a.call({ items });
  const message = { role: "toolResult", toolName: "ad_library", details: returned.details };
  a.entries.push({ type: "message", message });
  await a.end([message]);
  assert.equal(await host(cwd, "next-session").prompt(), undefined);
  assert.equal(network.mock.callCount(), 1);
});

test("registered boundary rejects internal parameters and returns sanitized service errors", async t => {
  const a = host(await project(t));
  const network = t.mock.method(globalThis, "fetch", async () => new Response("secret-upstream-body", { status: 403 }));
  for (const params of [{ recover: true }, { submission_key: "private" }]) assert.equal(Check(a.tool.parameters, params), false);
  for (const params of [{ recover: true }, { receipt, platform: "google" }, { items, receipt }, { items, keyword: "extra" }]) {
    const rejection = await a.call(params);
    assert.deepEqual(output(a.tool, rejection), { status: "error", error: { code: "invalid_request" } });
  }
  assert.equal(network.mock.callCount(), 0);
  assert.deepEqual(output(a.tool, await a.call({ receipt })), { status: "error", error: { code: "forbidden" } });
  assert.equal(network.mock.callCount(), 1);
});
