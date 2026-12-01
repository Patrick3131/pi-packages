import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readAdLibraryBatch,
  submitAdLibraryBatch,
} from "../src/features/ad-library/batch-client.js";
import { AdLibraryClientError } from "../src/features/ad-library/transport.js";

const ack = {
  batch_id: "batch-1",
  deadline_at: "2026-12-01T10:05:00Z",
  expires_at: "2026-12-01T10:20:00Z",
};
const item = { platform: "meta", domain: "example.test", country: "us" };
const hasCode = (code: string) => (error: unknown) =>
  error instanceof AdLibraryClientError && error.code === code;

test("explicit submissions each send one ordered request with a private, fresh admission key", async () => {
  const calls: Request[] = [];
  const options = {
    env: {},
    fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push(new Request(url, init));
      return Response.json(ack, { status: 202 });
    },
  };
  for (let i = 0; i < 2; i++)
    assert.deepEqual(await submitAdLibraryBatch([item, item], options), ack);
  assert.equal(calls.length, 2);
  const keys = new Set<string>();
  for (const call of calls) {
    assert.equal(call.method, "POST");
    assert.equal(call.url, "http://10.8.0.1:18080/v1/ad-library/batches");
    const key = call.headers.get("Idempotency-Key")!;
    assert.match(key, /^[a-f0-9-]{36}$/);
    keys.add(key);
    const normalized = { ...item, country: "US", active_only: true };
    assert.deepEqual(await call.json(), { items: [normalized, normalized] });
  }
  assert.equal(keys.size, 2);
});

test("transport failures, partial acknowledgements and uncertain gateway replies make exactly one submission", async () => {
  for (const respond of [
    () => {
      throw new Error("connection reset");
    },
    () => new Response('{"batch_id":', { status: 202 }),
    () => Response.json({ accepted: true }, { status: 202 }),
    () => Response.json(ack, { status: 200 }),
    ...[408, 500, 502, 503, 504].map(
      (status) => () => new Response(null, { status }),
    ),
  ]) {
    const calls: (string | undefined)[] = [];
    await assert.rejects(
      submitAdLibraryBatch([item], {
        env: {},
        fetch: async (_url, init) => {
          calls.push(init?.method);
          return respond();
        },
      }),
      hasCode("submission_unconfirmed"),
    );
    assert.deepEqual(calls, ["POST"]);
  }
});

test("invalid input never dispatches, definitive rejection is typed and cancellation preserves AbortError", async () => {
  let calls = 0;
  const options = {
    env: {},
    fetch: async () => {
      calls++;
      return Response.json(
        { error: { code: "coordinator_unavailable" } },
        { status: 503 },
      );
    },
  };
  await assert.rejects(
    submitAdLibraryBatch([], options),
    hasCode("invalid_request"),
  );
  await assert.rejects(
    submitAdLibraryBatch([item], { ...options, signal: AbortSignal.abort() }),
    { name: "AbortError" },
  );
  assert.equal(calls, 0);
  await assert.rejects(
    submitAdLibraryBatch([item], options),
    hasCode("unavailable"),
  );
  assert.equal(calls, 1);
  await assert.rejects(
    submitAdLibraryBatch([item], { env: {}, fetch: async () => new Response(null, { status: 404 }) }),
    hasCode("batch_not_supported"),
  );
  await assert.rejects(
    submitAdLibraryBatch([item], {
      env: {},
      fetch: async () => new Response(null, { status: 429 }),
    }),
    hasCode("queue_full"),
  );
  const controller = new AbortController();
  await assert.rejects(
    submitAdLibraryBatch([item], {
      env: {},
      signal: controller.signal,
      fetch: async () => {
        controller.abort();
        throw controller.signal.reason;
      },
    }),
    { name: "AbortError" },
  );
});

test("an explicit receipt read uses one fixed URL with a private header and validates the receipt", async () => {
  const receipt = {
    ...ack,
    counts: { pending: 1, running: 0, deferred: 0, finished: 0 },
    rows: [
      {
        position: 0,
        platform: "meta",
        selector: { kind: "domain", value: "example.test" },
        country: "US",
        filters: { active_only: true },
        status: "pending",
        terminal_reason: null,
        observed_at: null,
        identity: null,
        coverage: null,
        empty_evidence: null,
        sample: null,
      },
    ],
  };
  const calls: Request[] = [];
  const options = {
    env: {},
    fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push(new Request(url, init));
      return Response.json(receipt);
    },
  };
  assert.deepEqual(await readAdLibraryBatch("batch-1", options), receipt);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "GET");
  assert.equal(
    calls[0].url,
    "http://10.8.0.1:18080/v1/ad-library/batches/receipt",
  );
  assert.equal(calls[0].headers.get("Batch-Receipt"), "batch-1");
  assert.equal(calls[0].headers.has("Idempotency-Key"), false);
  await assert.rejects(
    readAdLibraryBatch("../by-key/secret", options),
    hasCode("invalid_request"),
  );
  assert.equal(calls.length, 1);
  await assert.rejects(
    readAdLibraryBatch("batch-2", options),
    hasCode("malformed"),
  );
  await assert.rejects(
    readAdLibraryBatch("expired", {
      env: {},
      fetch: async () => new Response(null, { status: 404 }),
    }),
    hasCode("batch_unavailable"),
  );
});
