import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatBatchReceipt,
  parseBatchAcknowledgement,
  parseBatchReceipt,
  type BatchReceipt,
} from "../../melon-data/src/ad-library/batch-receipt.js";

type Row = BatchReceipt["rows"][number];
const base = {
  schema_version: "ad_library_batch.v1",
  batch_id: "batch-1",
  deadline: "2026-12-01T10:05:00Z",
  expiry: "2026-12-01T10:20:00Z",
};
const pending: Row = {
  position: 0,
  status: "pending",
  platform: "meta",
  selector: { type: "domain", value: "acme.test" },
  country: "US",
  filters: { active_only: true, max_ads: 10 },
  outcome: null,
  identity: null,
  coverage: null,
  verified_empty: null,
  findings: null,
};
const resolved: NonNullable<Row["identity"]> = {
  status: "resolved",
  page_id: "1000",
  page_name: "Acme",
  votes: 4,
  total: 6,
  sample_truncated: false,
  evidence: "landing_url",
  candidates: null,
  follow_up: null,
};
const coverage: NonNullable<Row["coverage"]> = {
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
};
const empty: Row = {
  ...pending,
  status: "finished",
  outcome: { kind: "result" },
  identity: resolved,
  coverage,
  verified_empty: { verified: true, evidence: "exhausted_empty_search" },
};

function wire(...input: Row[]) {
  const rows = input.map((row, position) => ({ ...row, position }));
  const finished = rows.filter((row) => row.status === "finished").length;
  return {
    ...base,
    status: finished === rows.length ? "finished" : "pending",
    rows,
    counts: {
      items: rows.length,
      finished,
      failed: rows.filter(
        (row) =>
          row.outcome?.kind === "error" || row.outcome?.kind === "disabled",
      ).length,
    },
  };
}

test("maps the versioned admission and ordered receipt, preserving duplicate positions and identity evidence", () => {
  const ack = { ...base, items: 1, status: "pending" };
  assert.deepEqual(parseBatchAcknowledgement(ack, 1), {
    batch_id: base.batch_id,
    deadline_at: base.deadline,
    expires_at: base.expiry,
  });
  assert.throws(() => parseBatchAcknowledgement(ack, 2), /malformed/);
  assert.throws(
    () => parseBatchAcknowledgement({ ...ack, expiry: "2000-01-01T00:00:00Z" }),
    /malformed/,
  );
  const followup = { page_id: "42", country: "US", active_only: true };
  const ambiguous: Row = {
    ...pending,
    status: "finished",
    outcome: {
      kind: "error",
      code: "ad_library_page_ambiguous",
      reason: "weak_majority",
    },
    identity: {
      ...resolved,
      status: "ambiguous",
      sample_truncated: true,
      page_id: null,
      page_name: null,
      follow_up: followup,
      candidates: [
        {
          page_id: "42",
          page_name: "Acme",
          votes: 4,
          ads: 5,
          landing_domains: ["acme.test"],
        },
      ],
    },
  };
  const input = wire(
    ambiguous,
    {
      ...pending,
      selector: { type: "domain", value: "other.test" },
      status: "deferred",
    },
    ambiguous,
  );
  const parsed = parseBatchReceipt(input, base.batch_id);
  assert.deepEqual(parsed.rows, input.rows);
  assert.deepEqual(parsed.counts, {
    pending: 0,
    running: 0,
    deferred: 1,
    finished: 2,
  });
  const text = formatBatchReceipt(parsed);
  assert.match(
    text,
    /\[0\] meta domain="acme.test"[\s\S]+\[1\] meta domain="other.test"[\s\S]+\[2\] meta domain="acme.test"/,
  );
  assert.match(text, /weak_majority/);
  assert.match(
    text,
    /Candidate 1, page_id=42 "Acme", 4 votes from 5 ads, acme.test/,
  );
  assert.match(text, /Identity sample truncated=true/);
  assert.ok(text.includes(JSON.stringify({ platform: "meta", ...followup })));
  assert.doesNotMatch(text, /verified empty/i);
});

test("renders verified zeros only with positive evidence for the submitted selector", () => {
  const google: Row = {
    ...empty,
    platform: "google",
    identity: null,
    filters: { media_type: "all" },
    verified_empty: { verified: true, evidence: "healthy_control" },
  };
  const linkedin: Row = {
    ...empty,
    platform: "linkedin",
    selector: { type: "keyword", value: "Acme" },
    identity: null,
    filters: { payer: null },
    verified_empty: { verified: true, evidence: "explicit_empty_marker" },
  };
  const result = formatBatchReceipt(
    parseBatchReceipt(wire(empty, linkedin, google)),
  );
  assert.match(
    result,
    /Verified empty for keyword="Acme" in US \(explicit_empty_marker\)/,
  );
  for (const invalid of [
    { ...empty, identity: null },
    { ...empty, identity: { ...resolved, status: "unresolved" as const } },
    { ...empty, coverage: { ...coverage, complete: false } },
    { ...google, coverage: { ...coverage, provider_total: 165 } },
    { ...google, verified_empty: { verified: true, evidence: "no_marker" } },
    { ...linkedin, coverage: { ...coverage, unresolved_rows: 1 } },
  ])
    assert.throws(() => parseBatchReceipt(wire(invalid)), /malformed/);
  const inconclusive = {
    ...linkedin,
    verified_empty: { verified: false, evidence: "no_marker" },
  };
  const text = formatBatchReceipt(parseBatchReceipt(wire(inconclusive)));
  assert.match(text, /inconclusive.+no_marker/);
  assert.doesNotMatch(text, /verified empty/i);
});

test("retains sample denominators, null fields and disclosed omissions in bounded summaries", () => {
  const example = {
    id: "A1",
    format: "video",
    cta: null,
    headline: "Acme",
    first_shown: null,
    source_url: null,
  };
  const row: Row = {
    ...pending,
    platform: "google",
    filters: { media_type: "all", max_ads: 40 },
    status: "finished",
    outcome: { kind: "result" },
    coverage: {
      ...coverage,
      source_rows: 26,
      returned: 24,
      dropped: 1,
      unresolved_rows: 1,
      provider_total: 165,
      has_next_cursor: true,
      complete: false,
      truncation: ["page_budget"],
    },
    findings: {
      inspected: 24,
      previewed: 1,
      formats: { video: 24 },
      ctas: null,
      examples: [example],
      summary_truncated: false,
    },
  };
  const parsed = parseBatchReceipt(wire(row));
  assert.equal(parsed.rows[0].findings?.examples[0].source_url, null);
  const text = formatBatchReceipt(parsed);
  assert.match(
    text,
    /26 source rows, 24 returned, 1 dropped, 1 unresolved. Provider total 165/,
  );
  assert.match(
    text,
    /Formats among 24 inspected, 24 known, 0 unknown \(video=24\)/,
  );
  assert.match(text, /CTAs unavailable for 24 inspected/);
  assert.doesNotMatch(text, /https?:| · null/);
  const bounded = {
    ...row,
    findings: {
      ...row.findings!,
      formats: { video: 7 },
      ctas: { unknown: 24 },
      examples: [],
      summary_truncated: true,
    },
  };
  const truncated = formatBatchReceipt(parseBatchReceipt(wire(bounded)));
  assert.match(truncated, /17 omitted/);
  assert.match(truncated, /0 previews shown/);
  assert.match(truncated, /CTAs among 24 inspected, 0 known, 24 unknown/);
  assert.throws(
    () =>
      parseBatchReceipt(
        wire({
          ...bounded,
          findings: { ...bounded.findings, summary_truncated: false },
        }),
      ),
    /malformed/,
  );
});

test("rejects unexpected receipt metadata, private response fields and inconsistent counts before rendering", () => {
  const input = wire(pending);
  assert.throws(() => parseBatchReceipt(input, "different"), /malformed/);
  const disabled = wire({
    ...pending,
    status: "finished",
    outcome: { kind: "disabled" },
  });
  assert.equal(parseBatchReceipt(disabled).rows[0].outcome?.kind, "disabled");
  assert.throws(
    () =>
      parseBatchReceipt({
        ...disabled,
        counts: { ...disabled.counts, failed: 0 },
      }),
    /malformed/,
  );
  for (const invalid of [
    { ...input, schema_version: "future" },
    { ...input, status: "finished" },
    { ...input, counts: { ...input.counts, finished: 1 } },
    { ...input, rows: [{ ...pending, position: 1 }] },
    { ...input, rows: [{ ...pending, filters: { token: "secret" } }] },
    {
      ...input,
      rows: [{ ...pending, outcome: { kind: "result", transport: "private" } }],
    },
    { ...input, lease: "private" },
  ])
    assert.throws(() => parseBatchReceipt(invalid), /malformed/);
});
