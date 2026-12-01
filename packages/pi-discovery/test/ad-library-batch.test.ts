import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  adLibraryBatchJournalFile,
  readAdLibraryBatch,
  recoverAdLibraryBatch,
  submitAdLibraryBatch,
} from "../src/features/ad-library/batch/client.js";
import { batchCorrection } from "../src/features/ad-library/batch/schema.js";
import { formatAdLibraryBatch } from "../src/features/ad-library/batch/format.js";
import { AdLibraryClientError } from "../src/features/ad-library/transport.js";

const ITEMS = [
  { platform: "meta", domain: "owkin.com" },
  { platform: "linkedin", keyword: "owkin" },
  { platform: "google", domain: "clay.com" },
] as const;

const ADMISSION = {
  schema_version: "ad_library_batch.v1",
  batch_id: "b_1",
  deadline: "2026-12-01T19:00:00Z",
  expiry: "2026-12-01T19:20:00Z",
  items: 3,
  status: "pending",
};

function row(position: number, overrides: Record<string, unknown> = {}) {
  return {
    position,
    status: "finished",
    platform: "meta",
    selector: { type: "domain", value: "owkin.com" },
    country: "US",
    filters: { active_only: true, max_ads: 10 },
    outcome: { kind: "result" },
    identity: null,
    coverage: {
      returned: 24,
      source_rows: 24,
      unresolved_rows: 0,
      dropped: 0,
      provider_total: 165,
      pages: 1,
      failed_pages: 0,
      complete: true,
      has_next_cursor: false,
      truncation: [],
    },
    verified_empty: null,
    findings: {
      inspected: 24,
      previewed: 5,
      summary_truncated: false,
      formats: { video: 24 },
      ctas: { unknown: 24 },
      examples: [
        {
          id: "100000000",
          format: "video",
          cta: null,
          headline: "Owkin raises",
          first_shown: null,
          source_url: "https://www.linkedin.com/ad-library/detail/100000000",
        },
      ],
    },
    ...overrides,
  };
}

function receipt(rows: Array<Record<string, unknown>>, status: string) {
  return {
    schema_version: "ad_library_batch.v1",
    batch_id: "b_1",
    deadline: "2026-12-01T19:00:00Z",
    expiry: "2026-12-01T19:20:00Z",
    status,
    counts: {
      items: rows.length,
      finished: rows.filter((r) => r.status === "finished").length,
      failed: rows.filter(
        (r) => (r as { outcome?: { kind?: string } }).outcome?.kind === "error",
      ).length,
    },
    rows,
  };
}

function journalDir(): string {
  return mkdtempSync(join(tmpdir(), "ad-batch-"));
}

type Fetch = typeof fetch;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const errorBody = (code: string, status: number) =>
  json({ error: { code, request_id: "safe" } }, status);

test("submission journals the key before the first send and admits once", async (t) => {
  const dir = journalDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const posts: Array<{ url: string; headers: unknown; body: unknown }> = [];
  const fetch: Fetch = async (url, init) => {
    if (init?.method === "POST") {
      posts.push({
        url: String(url),
        headers: init.headers as Headers,
        body: JSON.parse(String(init.body)),
      });
      return json(ADMISSION, 202);
    }
    return json(receipt([row(1)], "finished"));
  };
  const submitted = await submitAdLibraryBatch(ITEMS, { env: {}, fetch, journalDir: dir });
  assert.equal(submitted.receipt.batch_id, "b_1");
  assert.match(submitted.submission_key, /^[0-9a-f-]{36}$/i);
  // The journal exists and is the deterministic slot for these items.
  const files = readdirSync(dir).filter((name) => name.endsWith(".json"));
  assert.equal(files.length, 1);
  const entry = JSON.parse(readFileSync(join(dir, files[0]), "utf8"));
  assert.equal(entry.submission_key, submitted.submission_key);
  assert.equal(entry.batch_id, "b_1");
  // Exactly one POST, carrying the journaled key and the normalized items.
  assert.equal(posts.length, 1);
  assert.equal(
    (posts[0].headers as unknown as Record<string, string>)['Idempotency-Key'],
    submitted.submission_key,
  );
  assert.equal(posts[0].url.endsWith("/v1/ad-library/batches"), true);
  assert.equal((posts[0].body as { items: unknown[] }).items.length, 3);
});

test("a crashed submission recovers through the by-key lookup, never a second POST", async (t) => {
  const dir = journalDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let posts = 0;
  let gets = 0;
  // First attempt: the transport dies mid-send after the journal was written.
  const failing: Fetch = async () => {
    posts += 1;
    throw new Error("connection reset");
  };
  await assert.rejects(
    submitAdLibraryBatch(ITEMS, { env: {}, fetch: failing, journalDir: dir }),
  );
  // The journal survived the crash with the key, before any admission was seen.
  const files = readdirSync(dir).filter((name) => name.endsWith(".json"));
  assert.equal(files.length, 1);
  const key = JSON.parse(readFileSync(join(dir, files[0]), "utf8")).submission_key;
  // Fresh invocation, same items: reads back through the keyed lookup only.
  const recovering: Fetch = async (url, init) => {
    if (init?.method === "POST") {
      posts += 1;
      return json(ADMISSION, 202);
    }
    gets += 1;
    assert.equal(String(url).endsWith(`/v1/ad-library/batches/by-key/${key}`), true);
    return json(receipt([row(1), row(2), row(3)], "finished"));
  };
  const recovered = await submitAdLibraryBatch(ITEMS, {
    env: {},
    fetch: recovering,
    journalDir: dir,
    recoveryDelayMs: 0,
  });
  assert.equal(posts, 1); // only the crashed first POST, never a fresh one
  assert.equal(gets, 1);
  assert.equal(recovered.receipt.batch_id, "b_1");
  assert.equal(recovered.submission_key, key);
});

test("an early by-key miss retries read-only and then succeeds", async (t) => {
  const dir = journalDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const seen: number[] = [];
  const fetch: Fetch = async (url, init) => {
    assert.equal(init?.method === "POST", false);
    seen.push(seen.length);
    return seen.length < 3
      ? errorBody("ad_library_unavailable", 404)
      : json(receipt([row(1)], "finished"));
  };
  const key = "0f0e0d0c-0b0a-4009-8007-600500400300";
  const receiptOut = await recoverAdLibraryBatch(key, {
    env: {},
    fetch,
    journalDir: dir,
    recoveryAttempts: 3,
    recoveryDelayMs: 0,
  });
  assert.equal(receiptOut.counts.finished, 1);
  assert.equal(seen.length, 3);
});

test("exhausted early misses end as a typed failure with zero admissions", async (t) => {
  const dir = journalDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let gets = 0;
  const fetch: Fetch = async () => {
    gets += 1;
    return errorBody("ad_library_unavailable", 404);
  };
  const key = "0f0e0d0c-0b0a-4009-8007-600500400300";
  await assert.rejects(
    recoverAdLibraryBatch(key, {
      env: {},
      fetch,
      journalDir: dir,
      recoveryAttempts: 3,
      recoveryDelayMs: 0,
    }),
    (error: unknown) =>
      error instanceof AdLibraryClientError &&
      error.serverCode === "ad_library_unavailable",
  );
  assert.equal(gets, 3);
});

test("a miss past the recorded expiry ends recovery without any request", async (t) => {
  const dir = journalDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const key = "0f0e0d0c-0b0a-4009-8007-600500400300";
  // A journal entry whose retention window has passed.
  const { writeFileSync } = await import("node:fs");
  writeFileSync(
    adLibraryBatchJournalFile(dir, [
      { platform: "meta", keyword: "expired" },
    ] as never),
    JSON.stringify({
      schema_version: "ad_library_batch_journal.v1",
      submission_key: key,
      created_at: "2026-12-01T18:00:00Z",
      request: { items: [{ platform: "meta", keyword: "expired" }] },
      batch_id: null,
      expiry: "2026-12-01T18:20:00Z",
    }),
  );
  let gets = 0;
  const fetch: Fetch = async () => {
    gets += 1;
    return json(receipt([row(1)], "finished"));
  };
  await assert.rejects(
    recoverAdLibraryBatch(key, { env: {}, fetch, journalDir: dir, recoveryDelayMs: 0 }),
    (error: unknown) =>
      error instanceof AdLibraryClientError &&
      error.serverCode === "ad_library_unavailable",
  );
  assert.equal(gets, 0);
});

test("conflict and disabled surface as typed errors; disabled frees the journal", async (t) => {
  const dir = journalDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const conflict: Fetch = async () => errorBody("ad_library_conflict", 409);
  await assert.rejects(
    submitAdLibraryBatch(ITEMS, { env: {}, fetch: conflict, journalDir: dir }),
    (error: unknown) =>
      error instanceof AdLibraryClientError &&
      error.serverCode === "ad_library_conflict",
  );
  // A conflict means the key is bound to other items: the journal stays.
  assert.equal(readdirSync(dir).filter((n) => n.endsWith(".json")).length, 1);

  const dir2 = journalDir();
  t.after(() => rmSync(dir2, { recursive: true, force: true }));
  const disabled: Fetch = async () => errorBody("ad_library_disabled", 401);
  await assert.rejects(
    submitAdLibraryBatch(ITEMS, { env: {}, fetch: disabled, journalDir: dir2 }),
    (error: unknown) =>
      error instanceof AdLibraryClientError &&
      error.serverCode === "ad_library_disabled",
  );
  // A definitive non-admission frees the slot for a later fresh key.
  assert.equal(readdirSync(dir2).filter((n) => n.endsWith(".json")).length, 0);
});

test("receipt reads are read-only and journal slots are deterministic", async (t) => {
  const dir = journalDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let gets = 0;
  const fetch: Fetch = async (url) => {
    gets += 1;
    assert.equal(String(url).endsWith("/v1/ad-library/batches/b_1"), true);
    return json(receipt([row(1), row(2), row(3)], "finished"));
  };
  const read = await readAdLibraryBatch("b_1", { env: {}, fetch, journalDir: dir });
  assert.equal(read.counts.items, 3);
  assert.equal(gets, 1);
  // The same items always map to the same journal slot.
  const a = adLibraryBatchJournalFile(dir, ITEMS as never);
  const b = adLibraryBatchJournalFile(dir, ITEMS.slice() as never);
  assert.equal(a, b);
});

test("rendering carries evidence, zeros, follow-ups and the pending hint", () => {
  const rows = [
    row(1, {
      platform: "linkedin",
      selector: { type: "keyword", value: "owkin" },
    }),
    row(2, {
      platform: "meta",
      selector: { type: "domain", value: "empty.example" },
      identity: {
        status: "unresolved",
        page_id: null,
        page_name: null,
        votes: null,
        total: null,
        sample_truncated: false,
        evidence: null,
        candidates: [
          {
            page_id: "9",
            page_name: "Empty Brand",
            votes: 1,
            ads: 1,
            landing_domains: [],
          },
        ],
        follow_up: { page_id: "9", country: "US", active_only: true },
      },
      coverage: {
        returned: 0,
        source_rows: 0,
        unresolved_rows: 0,
        dropped: 0,
        provider_total: null,
        pages: 1,
        failed_pages: 0,
        complete: false,
        has_next_cursor: false,
        truncation: [],
      },
      verified_empty: { verified: false, evidence: "continuation_available" },
      findings: {
        inspected: 0,
        previewed: 0,
        summary_truncated: false,
        formats: {},
        ctas: {},
        examples: [],
      },
    }),
    row(3, {
      platform: "google",
      selector: { type: "domain", value: "zero.example" },
      coverage: {
        returned: 0,
        source_rows: 0,
        unresolved_rows: 0,
        dropped: 0,
        provider_total: null,
        pages: 1,
        failed_pages: 0,
        complete: true,
        has_next_cursor: false,
        truncation: [],
      },
      verified_empty: { verified: true, evidence: "healthy_control" },
      findings: null,
    }),
  ];
  const pending = receipt(rows.slice(0, 2).map((r) => ({ ...r, status: "pending" })), "pending");
  const formattedPending = formatAdLibraryBatch(pending as never, "key-1");
  assert.match(formattedPending.summary, /Ad Library batch b_1 · 0\/2 finished/);
  assert.match(formattedPending.text, /re-call with batch_id/);
  assert.equal(formattedPending.details.submission_key, "key-1");

  const finished = formatAdLibraryBatch(receipt(rows, "finished") as never);
  const text = finished.text;
  assert.match(text, /24 returned of 165 declared/);
  assert.match(text, /complete/);
  assert.match(text, /zero ads inconclusive \(continuation_available\)/);
  assert.match(text, /identity unresolved/);
  assert.match(text, /candidates: Empty Brand/);
  assert.match(text, /follow up with page_id=9/);
  assert.match(text, /verified empty \(healthy_control\)/);
  assert.match(text, /24 inspected · 5 previewed/);
  assert.match(text, /first-page sample, not total active inventory/);
  assert.equal(finished.details.status, "finished");
});

test("parameter correction rejects empty and oversize item lists", () => {
  assert.match(batchCorrection({ items: [] })!, /1 to 24/);
  assert.match(batchCorrection({ items: new Array(25).fill(ITEMS[0]) })!, /1 to 24/);
  assert.equal(batchCorrection({ items: ITEMS }), undefined);
  assert.match(batchCorrection({})!, /Supply items/);
  assert.match(batchCorrection({ batch_id: "../escape" })!, /opaque receipt id/);
  assert.match(batchCorrection({ submission_key: "not-a-uuid" })!, /UUID/);
});

test("google rows with null ctas and source urls parse as valid receipts", async (t) => {
  // The server contract: Google publishes no CTA and no public permalink, so
  // its rows carry null ctas and null example source urls.
  const dir = journalDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const googleRow = row(1, {
    platform: "google",
    selector: { type: "domain", value: "clay.com" },
    findings: {
      inspected: 2,
      previewed: 2,
      summary_truncated: false,
      formats: { text: 2 },
      ctas: null,
      examples: [
        {
          id: "CR1",
          format: "text",
          cta: null,
          headline: "Clay",
          first_shown: "2026-11-01",
          source_url: null,
        },
      ],
    },
  });
  const fetch: Fetch = async () => json(receipt([googleRow], "finished"));
  const read = await readAdLibraryBatch("b_1", { env: {}, fetch, journalDir: dir });
  assert.equal(read.rows[0].findings?.ctas, null);
  assert.equal(read.rows[0].findings?.examples[0].source_url, null);
});
