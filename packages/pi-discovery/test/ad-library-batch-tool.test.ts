import assert from "node:assert/strict";
import { test } from "node:test";
import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import type { TSchema } from "typebox";
import { Check } from "typebox/value";
import { registerAdLibrary } from "../src/features/ad-library/tools.js";

type Tool = {
  name: string;
  parameters: TSchema;
  outputSchema: TSchema;
  execute(id: string, input: unknown): Promise<AgentToolResult<unknown>>;
};

function registeredTool(): Tool {
  const tools: Tool[] = [];
  registerAdLibrary({ registerTool: (tool: Tool) => tools.push(tool) } as never);
  assert.deepEqual(tools.map((tool) => tool.name), ["ad_library"]);
  return tools[0];
}

const items = [{ platform: "meta", domain: "example.test" }] as const;
const receipt = "r_6a5fcfc1";
const batchPath = "/v1/ad-library/batches";

function output(tool: Tool, result: AgentToolResult<unknown>, privateKey?: string) {
  assert.ok(Check(tool.outputSchema, result.structuredContent));
  assert.deepEqual(result.details, result.structuredContent);
  assert.doesNotMatch(JSON.stringify(result), /submission_key|idempotency-key|secret-upstream-body/i);
  if (privateKey) assert.ok(!JSON.stringify(result).includes(privateKey));
  return result.structuredContent;
}

test("registered tool submits and reads the public receipt through separate operations", async (t) => {
  const tool = registeredTool();
  const now = Date.now();
  const ack = {
    batch_id: receipt,
    deadline_at: new Date(now + 300_000).toISOString(),
    expires_at: new Date(now + 1_200_000).toISOString(),
  };
  const requests: string[] = [];
  let key = "";
  let finished = false;
  const pending = {
    position: 0, platform: "meta", selector: { kind: "domain", value: "example.test" },
    country: "US", filters: { active_only: true }, status: "pending", terminal_reason: null,
    observed_at: null, identity: null, coverage: null, empty_evidence: null, sample: null,
  };
  const unresolved = {
    ...pending, status: "finished", terminal_reason: "no_votes",
    observed_at: new Date(now).toISOString(), identity: { status: "unresolved", reason: "no_votes" },
  };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    requests.push(`${init.method} ${path}`);
    const headers = new Headers(init.headers);
    if (path === batchPath && init.method === "POST") {
      key = headers.get("Idempotency-Key") ?? "";
      assert.match(key, /^[\da-f-]{36}$/);
      return Response.json(ack, { status: 202 });
    }
    assert.equal(path, `${batchPath}/receipt`);
    assert.equal(headers.get("Batch-Receipt"), receipt);
    return Response.json({
      ...ack, rows: [finished ? unresolved : pending],
      counts: { pending: Number(!finished), running: 0, deferred: 0, finished: Number(finished) },
    });
  });
  const call = (params: unknown) => tool.execute("fixture", params);
  assert.equal(Reflect.get(tool.parameters, "type"), "object");
  assert.ok(Check(tool.parameters, { items }));
  const accepted = await call({ items });
  assert.deepEqual(output(tool, accepted, key), { status: "accepted", receipt, expires_at: ack.expires_at });
  assert.ok(Check(tool.parameters, { receipt }));
  for (const [done, status, row] of [[false, "in_progress", pending], [true, "complete", unresolved]] as const) {
    finished = done;
    // A fresh registration can read the original receipt without project state.
    const read = await registeredTool().execute("reader", { receipt });
    assert.deepEqual(output(tool, read, key), {
      status, receipt, expires_at: ack.expires_at, rows: [row],
      counts: { pending: Number(!done), running: 0, deferred: 0, finished: Number(done) },
    });
    assert.match(JSON.stringify(read.content), /example\.test/);
  }
  assert.deepEqual(requests, [`POST ${batchPath}`, `GET ${batchPath}/receipt`, `GET ${batchPath}/receipt`]);
});

test("an unconfirmed submission returns one sanitized error and sends exactly one request", async (t) => {
  const tool = registeredTool();
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    requests.push(`${init.method} ${new URL(url).pathname}`);
    throw new Error("secret-upstream-body");
  });
  const result = await tool.execute("fixture", { items });
  assert.equal(result.isError, true);
  assert.deepEqual(output(tool, result), { status: "error", error: { code: "submission_unconfirmed" } });
  assert.deepEqual(requests, [`POST ${batchPath}`]);
});

test("registered boundary rejects internal and mixed parameters and returns sanitized service errors", async (t) => {
  const tool = registeredTool();
  const network = t.mock.method(globalThis, "fetch", async () => new Response("secret-upstream-body", { status: 403 }));
  const call = (params: unknown) => tool.execute("fixture", params);
  for (const params of [{ recover: true }, { submission_key: "private" }])
    assert.equal(Check(tool.parameters, params), false);
  for (const params of [{ recover: true }, { receipt, platform: "google" }, { recover: true, submission_key: "private" }, { items, receipt }, { items, keyword: "extra" }]) {
    const rejection = await call(params);
    assert.equal(rejection.isError, true);
    assert.deepEqual(output(tool, rejection), { status: "error", error: { code: "invalid_request" } });
  }
  assert.equal(network.mock.callCount(), 0);
  const denied = await call({ receipt });
  assert.equal(denied.isError, true);
  assert.deepEqual(output(tool, denied), { status: "error", error: { code: "forbidden" } });
  assert.equal(network.mock.callCount(), 1);
});
