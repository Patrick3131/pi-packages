import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import {
  markAdLibraryBatchesDelivered,
  readAdLibraryBatch,
  recoverAdLibraryBatches,
  submitAdLibraryBatch,
  type BatchClientOptions,
} from "../src/features/ad-library/batch-client.js";
import { AdLibraryClientError } from "../../melon-data/src/ad-library/transport.js";

const start = Date.parse("2026-12-01T10:00:00Z");
const ack = {
  batch_id: "batch-1",
  deadline_at: "2026-12-01T10:05:00Z",
  expires_at: "2026-12-01T10:20:00Z",
};
const wire = {
  schema_version: "ad_library_batch.v1",
  batch_id: ack.batch_id,
  deadline: ack.deadline_at,
  expiry: ack.expires_at,
  status: "pending",
};
const response = (items = 1, status = 200) =>
  Response.json({ ...wire, items }, { status });
const item = { platform: "meta", domain: "example.test", country: "us" };
const hasCode = (code: string) => (error: unknown) =>
  error instanceof AdLibraryClientError && error.code === code;

async function config(
  t: TestContext,
): Promise<BatchClientOptions & { journalDir: string }> {
  const journalDir = await mkdtemp(join(tmpdir(), "pi-batch-"));
  t.after(() => rm(journalDir, { recursive: true, force: true }));
  return {
    journalDir,
    env: {},
    operationId: "session/tool-call",
    operationStartedAt: start,
    now: () => start,
  };
}

test("journal survives a process exit after the first send; restart handles an early miss with keyed GETs", async (t) => {
  const options = await config(t);
  const moduleUrl = new URL(
    "../src/features/ad-library/batch-client.ts",
    import.meta.url,
  ).href;
  const child = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "--eval",
      `
    import {submitAdLibraryBatch} from ${JSON.stringify(moduleUrl)};
    import {writeSync} from 'node:fs';
    await submitAdLibraryBatch(${JSON.stringify([item, item])},{journalDir:process.argv[1],env:{},operationId:'session/tool-call',now:()=>${start},fetch:async(url,init)=>{
      writeSync(1,JSON.stringify({url,method:init.method,headers:init.headers,items:JSON.parse(init.body).items})); process.exit(71);
    }});`,
      options.journalDir,
    ],
    { encoding: "utf8" },
  );
  assert.equal(child.status, 71, child.stderr);
  const sent = JSON.parse(child.stdout);
  assert.equal(sent.method, "POST");
  assert.equal(sent.url, "http://10.8.0.1:18080/v1/ad-library/batches");
  const [scope] = await readdir(options.journalDir);
  const [op] = await readdir(join(options.journalDir, scope));
  const dir = join(options.journalDir, scope, op);
  const file = join(dir, "intent.json");
  const intent = JSON.parse(await readFile(file, "utf8"));
  assert.deepEqual(intent.items, sent.items);
  assert.equal(intent.items.length, 2);
  assert.equal(intent.key, sent.headers["Idempotency-Key"]);
  assert.equal((await stat(dir)).mode & 0o777, 0o700);
  assert.equal((await stat(file)).mode & 0o777, 0o600);
  const calls: Request[] = [];
  const restarted = {
    ...options,
    fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push(new Request(url, init));
      return calls.length === 1
        ? new Response(null, { status: 404 })
        : response(2);
    },
  };
  assert.deepEqual(await recoverAdLibraryBatches(restarted), {
    acknowledgements: [ack],
    pending: 0,
    expired: 0,
  });
  assert.deepEqual(
    calls.map((c) => [c.method, c.url, c.headers.get("Idempotency-Key")]),
    Array(2).fill([
      "GET",
      "http://10.8.0.1:18080/v1/ad-library/batches/by-key",
      intent.key,
    ]),
  );
  // ACK is still pending delivery until the host commits its tool result.
  assert.deepEqual(
    (await recoverAdLibraryBatches(restarted)).acknowledgements,
    [ack],
  );
  await markAdLibraryBatchesDelivered(new Set([ack.batch_id]), restarted);
  assert.deepEqual(
    (await recoverAdLibraryBatches(restarted)).acknowledgements,
    [],
  );
  assert.deepEqual(await submitAdLibraryBatch([item, item], restarted), ack);
  assert.equal(calls.length, 2);
});

test("simultaneous same-operation submissions admit once; a mismatched body conflicts and a new operation admits afresh", async (t) => {
  const options = await config(t);
  const keys: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const concurrent = {
    ...options,
    fetch: async (_url: RequestInfo | URL, init?: RequestInit) => {
      const key = new Headers(init?.headers).get("Idempotency-Key")!;
      if (init?.method === "POST") {
        keys.push(key);
        if (keys.length === 1) await gate;
        return response(1, 202);
      }
      release();
      return response();
    },
  };
  const [a, b] = await Promise.all([
    submitAdLibraryBatch([item], concurrent),
    submitAdLibraryBatch([item], concurrent),
  ]);
  assert.deepEqual(a, b);
  assert.equal(keys.length, 1);
  await assert.rejects(
    submitAdLibraryBatch([{ ...item, country: "gb" }], concurrent),
    hasCode("batch_conflict"),
  );
  await submitAdLibraryBatch([item], {
    ...concurrent,
    operationId: "new-call",
  });
  assert.equal(new Set(keys).size, 2);
});

test("transport failures and incomplete success recover only through GET; a pending entry remains discoverable", async (t) => {
  const options = await config(t);
  const inconclusiveResponses = [
    () => {
      throw new Error("lost ack");
    },
    () => new Response('{"batch_id":', { status: 202 }),
    () => new Response(null, { status: 504 }),
    () => Response.json({ error: { code: "coordinator_unavailable" } }, { status: 503 }),
  ];
  for (const [index, bad] of inconclusiveResponses.entries()) {
    const methods: string[] = [];
    const r = await submitAdLibraryBatch([item], {
      ...options,
      operationId: String(index),
      fetch: async (_url, init) => {
        methods.push(init!.method!);
        return init?.method === "POST" ? bad() : response();
      },
    });
    assert.deepEqual(r, ack);
    assert.deepEqual(methods, ["POST", "GET"]);
  }
  const methods: string[] = [];
  const pending = {
    ...options,
    operationId: "uncertain",
    fetch: async (_url: RequestInfo | URL, init?: RequestInit) => {
      methods.push(init!.method!);
      return new Response(null, {
        status: init?.method === "POST" ? 408 : 404,
      });
    },
  };
  await assert.rejects(
    submitAdLibraryBatch([item], pending),
    hasCode("submission_unconfirmed"),
  );
  assert.deepEqual(methods, ["POST", "GET", "GET", "GET"]);
  const recovered = await recoverAdLibraryBatches({
    ...options,
    fetch: async () => new Response(null, { status: 500 }),
  });
  assert.equal(recovered.pending, 1);
  assert.equal(recovered.acknowledgements.length, inconclusiveResponses.length);
});

test("late recovery expires the intent and collects private records; replaying the old call never submits again", async (t) => {
  const options = await config(t);
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(
    submitAdLibraryBatch([item], {
      ...options,
      signal: controller.signal,
      fetch: async () => {
        calls++;
        controller.abort();
        throw controller.signal.reason;
      },
    }),
    { name: "AbortError" },
  );
  const late = {
    ...options,
    now: () => start + 20 * 60_000 + 1,
    fetch: async () => {
      calls++;
      return response();
    },
  };
  assert.deepEqual(await recoverAdLibraryBatches(late), {
    acknowledgements: [],
    pending: 0,
    expired: 1,
  });
  const [scope] = await readdir(options.journalDir);
  assert.deepEqual(await readdir(join(options.journalDir, scope)), []);
  await assert.rejects(
    submitAdLibraryBatch([item], late),
    hasCode("batch_unavailable"),
  );
  assert.equal(calls, 1);
});

test("rejection is repeatable without admission; origin changes isolate keys and local failure stops before dispatch", async (t) => {
  const options = await config(t);
  let calls = 0;
  const rejections = [
    [401, "ad_library_disabled", "batch_disabled"],
    [401, "unauthorized", "unauthorized"],
    [404, "not_found", "batch_not_supported"],
    [422, "invalid_request", "invalid_request"],
    [429, "ad_library_queue_full", "queue_full"],
  ] as const;
  for (const [status, wireCode, code] of rejections) {
    const client = {
      ...options,
      operationId: wireCode,
      fetch: async () => {
        calls++;
        return Response.json(
          { error: { code: wireCode } },
          { status },
        );
      },
    };
    for (let i = 0; i < 2; i++)
      await assert.rejects(submitAdLibraryBatch([item], client), hasCode(code));
  }
  assert.equal(calls, rejections.length);
  const active = {
    ...options,
    fetch: async () => {
      calls++;
      return response(1, 202);
    },
  };
  await submitAdLibraryBatch([item], active);
  assert.equal(
    (
      await recoverAdLibraryBatches({
        ...active,
        env: { DISCOVERY_BASE_URL: "https://staging.test" },
      })
    ).acknowledgements.length,
    0,
  );
  const file = join(options.journalDir, "file");
  await writeFile(file, "occupied");
  await assert.rejects(
    submitAdLibraryBatch([item], { ...active, journalDir: file }),
    hasCode("journal_unavailable"),
  );
  assert.equal(calls, rejections.length + 1);
});

test("a receipt alone reads the correct snapshot via a fixed read-only route", async () => {
  const row = {
    position: 0,
    status: "pending",
    platform: "meta",
    selector: { type: "domain", value: "example.test" },
    country: "US",
    filters: { active_only: true },
    outcome: null,
    identity: null,
    coverage: null,
    verified_empty: null,
    findings: null,
  };
  const calls: Request[] = [];
  const options = {
    env: {},
    fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push(new Request(url, init));
      return Response.json({
        ...wire,
        counts: { items: 1, finished: 0, failed: 0 },
        rows: [row],
      });
    },
  };
  assert.deepEqual(await readAdLibraryBatch("batch-1", options), {
    ...ack,
    counts: { pending: 1, running: 0, deferred: 0, finished: 0 },
    rows: [row],
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "GET");
  assert.equal(
    calls[0].url,
    "http://10.8.0.1:18080/v1/ad-library/batches/receipt",
  );
  assert.equal(calls[0].headers.get("Batch-Receipt"), "batch-1");
  await assert.rejects(
    readAdLibraryBatch("../secret", options),
    hasCode("invalid_request"),
  );
  assert.equal(calls.length, 1);
});
