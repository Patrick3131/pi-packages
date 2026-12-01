import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatBatchReceipt,
  parseBatchAcknowledgement,
  parseBatchReceipt,
  type BatchReceipt,
} from "../src/features/ad-library/batch-receipt.js";

type Row = BatchReceipt["rows"][number];
const ack = {
  batch_id: "batch-1",
  deadline_at: "2026-12-01T10:05:00Z",
  expires_at: "2026-12-01T10:20:00Z",
};
const pending: Row = {
  position: 0,
  platform: "meta",
  selector: { kind: "domain", value: "acme.test" },
  country: "US",
  filters: { active_only: true },
  status: "pending",
  terminal_reason: null,
  observed_at: null,
  identity: null,
  coverage: null,
  empty_evidence: null,
  sample: null,
};
const coverage: NonNullable<Row["coverage"]> = {
  source_rows: 0,
  returned: 0,
  provider_total: null,
  dropped_rows: 0,
  unresolved_rows: 0,
  cursor_available: false,
  exhausted: true,
  page_failure: null,
  truncation: null,
  details: null,
};
const empty: Row = {
  ...pending,
  status: "finished",
  terminal_reason: "verified_empty",
  observed_at: "2026-12-01T10:01:00Z",
  identity: { status: "resolved" },
  coverage,
  empty_evidence: "meta_exhausted_empty",
};
function receipt(...items: Row[]): BatchReceipt {
  const counts = { pending: 0, running: 0, deferred: 0, finished: 0 };
  const rows = items.map((row, position) => {
    counts[row.status]++;
    return { ...row, position };
  });
  return { ...ack, counts, rows };
}

test("receipt alone preserves repeated selectors and candidate evidence in result order", () => {
  const followup = { platform: "meta", country: "US", page_id: "42", active_only: true } as const;
  const row: Row = {
    ...empty,
    terminal_reason: "weak_majority",
    coverage: null,
    empty_evidence: null,
    identity: {
      status: "ambiguous",
      reason: "weak_majority",
      sample_truncated: true,
      retry_with: followup,
      candidates: [
        { page_id: "42", page_name: "Acme", votes: 4, ads: 5, landing_domains: ["acme.test"] },
        { page_id: "10", votes: 2, ads: 3 },
      ],
    },
  };
  const receiptOnly = receipt(
    row,
    {
      ...row,
      selector: { kind: "domain", value: "other.test" },
      terminal_reason: "no_votes",
      identity: { status: "unresolved", reason: "no_votes" },
    },
    row,
    { ...pending, status: "deferred" },
  );
  const data = parseBatchReceipt(JSON.parse(JSON.stringify(receiptOnly)), ack.batch_id);
  assert.deepEqual(data, receiptOnly);
  const text = formatBatchReceipt(data);
  assert.match(
    text,
    /\[0\] meta domain="acme.test"[\s\S]+\[1\] meta domain="other.test"[\s\S]+\[2\] meta domain="acme.test"/,
  );
  assert.match(text, /identity unresolved \(no_votes\)/);
  assert.match(text, /sample truncated=true/);
  assert.match(text, /Candidate 1, page_id=42 "Acme", 4 votes from 5 ads, acme.test/);
  assert.match(text, /Candidate 2, page_id=10/);
  assert.ok(text.includes(JSON.stringify(followup)));
  assert.doesNotMatch(text, /verified empty/i);
  assert.throws(() => parseBatchReceipt(receipt({ ...row, country: "DE" })), /malformed/);
});

test("verified zeros require positive platform evidence that agrees with coverage and selector scope", () => {
  const google: Row = {
    ...empty,
    platform: "google",
    filters: { media_type: "all" },
    empty_evidence: "google_healthy_control",
  };
  const linkedin: Row = {
    ...empty,
    platform: "linkedin",
    filters: {},
    selector: { kind: "keyword", value: "acme" },
    identity: { status: "outside_scope" },
    empty_evidence: "linkedin_no_results_marker",
  };
  const text = formatBatchReceipt(parseBatchReceipt(receipt(empty, google, linkedin)));
  assert.match(text, /Verified empty for keyword="acme" in US \(linkedin_no_results_marker\)/);
  assert.doesNotMatch(text, /Verified empty advertiser/);
  for (const bad of [
    { ...empty, identity: { status: "unresolved" } },
    { ...empty, coverage: { ...coverage, cursor_available: true, exhausted: false } },
    { ...empty, coverage: { ...coverage, exhausted: false } }, // Meta domain can hide continuation.
    { ...google, coverage: { ...coverage, provider_total: 165 } },
    { ...google, empty_evidence: null },
    { ...linkedin, empty_evidence: null },
    { ...linkedin, empty_evidence: "google_healthy_control" },
    { ...linkedin, coverage: { ...coverage, provider_total: 165 } },
  ] as Row[])
    assert.throws(() => parseBatchReceipt(receipt(bad)), /malformed/);
  for (const terminal_reason of [
    "weak_majority",
    "control_unavailable",
    "zero_heading_without_marker",
    "contradictory_total",
    "page_not_exhausted",
  ]) {
    const inconclusive = { ...empty, terminal_reason, empty_evidence: null };
    const text = formatBatchReceipt(parseBatchReceipt(receipt(inconclusive)));
    assert.ok(text.includes(terminal_reason));
    assert.doesNotMatch(text, /Verified empty/);
  }
});

test("renders inspected denominators, advisory totals, partial page evidence and sourced previews", () => {
  const examples = Array.from({ length: 5 }, (_, i) => ({
    ad_id: String(i + 1),
    source_url: `https://example.test/ads/${i + 1}`,
  }));
  const row: Row = {
    ...empty,
    platform: "linkedin",
    selector: { kind: "account_owner", value: "Acme" },
    filters: {},
    empty_evidence: null,
    terminal_reason: "page_cap",
    coverage: {
      ...coverage,
      source_rows: 26,
      returned: 24,
      dropped_rows: 1,
      unresolved_rows: 1,
      provider_total: 165,
      cursor_available: true,
      exhausted: false,
      truncation: "page_cap",
      details: { requested: 0, returned: 0, failed: 0 },
    },
    sample: {
      inspected: 24,
      previewed: 5,
      formats: { video: 24, unknown: 0 },
      ctas: { unknown: 24 },
      examples,
      summary_truncated: true,
    },
  };
  const text = formatBatchReceipt(parseBatchReceipt(receipt(row)));
  assert.match(text, /26 source rows, 24 returned, 1 dropped, 1 unresolved. Provider total 165/);
  assert.match(text, /24 inspected, 5 previewed, summary truncated=true/);
  assert.match(text, /CTAs among 24 inspected, 0 known, 24 unknown/);
  assert.match(text, /Formats among 24 inspected, 24 known, 0 unknown \(video=24\)/);
  assert.match(text, /https:\/\/example.test\/ads\/5/);
  const historical = structuredClone(row);
  historical.sample!.ctas = { learn_more: 18, unknown: 6 };
  historical.coverage!.details = { requested: 24, returned: 18, failed: 6 };
  assert.match(formatBatchReceipt(parseBatchReceipt(receipt(historical))), /18 known, 6 unknown/);
  historical.sample!.ctas.unknown = 0;
  assert.throws(() => parseBatchReceipt(receipt(historical)), /malformed/);
  const dropped = {
    ...row,
    sample: null,
    coverage: { ...coverage, source_rows: 2, returned: 1, unresolved_rows: 1 },
  };
  assert.match(
    formatBatchReceipt(parseBatchReceipt(receipt(dropped))),
    /2 source rows, 1 returned, 0 dropped, 1 unresolved[\s\S]+exhausted=true/,
  );
});

test("rejects malformed or out-of-scope receipt fields before exposing results", () => {
  const input = receipt(pending);
  assert.throws(() => parseBatchReceipt(input, "other-batch"), /malformed/);
  assert.throws(
    () => parseBatchReceipt({ ...input, counts: { ...input.counts, deferred: 1 } }),
    /malformed/,
  );
  assert.throws(
    () => parseBatchReceipt({ ...input, rows: [{ ...pending, position: 1 }] }),
    /malformed/,
  );
  assert.throws(
    () =>
      parseBatchReceipt({ ...input, rows: [{ ...pending, terminal_reason: "verified_empty" }] }),
    /malformed/,
  );
  assert.throws(
    () => parseBatchReceipt({ ...input, rows: [{ ...pending, filters: { token: "secret" } }] }),
    /malformed/,
  );
  assert.throws(
    () =>
      parseBatchReceipt({
        ...input,
        rows: [{ ...pending, identity: { status: "ambiguous", raw: "private" } }],
      }),
    /malformed/,
  );
  assert.throws(() => parseBatchReceipt({ ...input, worker: "internal" }), /malformed/);
  assert.throws(() => parseBatchReceipt({ ...input, rows: [] }), /malformed/);
  assert.deepEqual(parseBatchAcknowledgement(ack), ack);
  for (const bad of [
    { ...ack, expires_at: "soon" },
    { ...ack, expires_at: "2000-01-01T00:00:00Z" },
    { ...ack, batch_id: "by-key/a" },
  ]) {
    assert.throws(() => parseBatchAcknowledgement(bad), /malformed/);
  }
});
