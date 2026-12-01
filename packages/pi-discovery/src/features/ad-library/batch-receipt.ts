import { Type, type Static, type TSchema } from "typebox";
import { Check } from "typebox/value";
import { AdLibraryClientError } from "./transport.js";

const closed = { additionalProperties: false };
const nullable = <T extends TSchema>(schema: T) => Type.Union([schema, Type.Null()]);
const count = Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER });
const text = (maxLength: number) => Type.String({ minLength: 1, maxLength });
const reason = Type.String({ pattern: "^[a-z][a-z0-9_]{0,63}$" });
const dateTime = Type.String({
  maxLength: 40,
  pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$",
});
const batchId = Type.String({ pattern: "^[A-Za-z0-9_-]{1,128}$" });
export const isBatchId = (value: unknown): value is string => Check(batchId, value);
export const batchAcknowledgementSchema = Type.Object(
  {
    batch_id: batchId,
    deadline_at: dateTime,
    expires_at: dateTime,
  },
  closed,
);
export type BatchAcknowledgement = Static<typeof batchAcknowledgementSchema>;

const country = Type.String({ pattern: "^(?:[A-Z]{2}|ALL|anywhere)$" });
const filters = Type.Object(
  {
    active_only: Type.Optional(Type.Boolean()),
    media_type: Type.Optional(Type.Enum(["text", "image", "video", "all"])),
    payer: Type.Optional(text(200)),
    account_owner: Type.Optional(text(200)),
    date_option: Type.Optional(text(32)),
    start_date: Type.Optional(text(10)),
    end_date: Type.Optional(text(10)),
    sort: Type.Optional(Type.Enum(["newest", "oldest"])),
  },
  closed,
);
const pageId = Type.String({ pattern: "^[0-9]{1,32}$" });
const identity = Type.Object(
  {
    status: Type.Enum(["resolved", "ambiguous", "unresolved", "outside_scope"]),
    reason: Type.Optional(reason),
    candidates: Type.Optional(
      Type.Array(
        Type.Object(
          {
            page_id: pageId,
            page_name: Type.Optional(nullable(text(256))),
            votes: count,
            ads: count,
            landing_domains: Type.Optional(Type.Array(text(253), { maxItems: 5 })),
          },
          closed,
        ),
        { maxItems: 5 },
      ),
    ),
    sample_truncated: Type.Optional(Type.Boolean()),
    retry_with: Type.Optional(
      Type.Object(
        {
          platform: Type.Literal("meta"),
          page_id: pageId,
          country,
          active_only: Type.Boolean(),
        },
        closed,
      ),
    ),
  },
  closed,
);
const coverage = Type.Object(
  {
    source_rows: count,
    returned: count,
    provider_total: nullable(count),
    cursor_available: nullable(Type.Boolean()),
    exhausted: nullable(Type.Boolean()),
    dropped_rows: count,
    unresolved_rows: count,
    page_failure: nullable(reason),
    truncation: nullable(reason),
    details: nullable(Type.Object({ requested: count, returned: count, failed: count }, closed)),
  },
  closed,
);
const histogram = Type.Record(Type.String({ pattern: "^[^\\x00-\\x1f]{1,100}$" }), count, {
  ...closed,
  minProperties: 1,
  maxProperties: 128,
});
const sample = Type.Object(
  {
    inspected: count,
    previewed: count,
    formats: histogram,
    ctas: histogram,
    examples: Type.Array(
      Type.Object(
        {
          ad_id: text(128),
          source_url: Type.String({ pattern: "^https?://[^\\s]+$", maxLength: 2048 }),
          summary: Type.Optional(text(512)),
        },
        closed,
      ),
      { maxItems: 5 },
    ),
    summary_truncated: Type.Boolean(),
  },
  closed,
);
const row = Type.Object(
  {
    position: Type.Integer({ minimum: 0, maximum: 23 }),
    platform: Type.Enum(["meta", "linkedin", "google"]),
    selector: Type.Object(
      {
        kind: Type.Enum([
          "keyword",
          "domain",
          "page_id",
          "linkedin_url",
          "advertiser_id",
          "payer",
          "account_owner",
        ]),
        value: text(253),
      },
      closed,
    ),
    country,
    filters,
    status: Type.Enum(["pending", "running", "deferred", "finished"]),
    terminal_reason: nullable(reason),
    observed_at: nullable(dateTime),
    identity: nullable(identity),
    coverage: nullable(coverage),
    empty_evidence: nullable(
      Type.Enum(["meta_exhausted_empty", "google_healthy_control", "linkedin_no_results_marker"]),
    ),
    sample: nullable(sample),
  },
  closed,
);
export const batchReceiptSchema = Type.Object(
  {
    ...batchAcknowledgementSchema.properties,
    counts: Type.Object(
      { pending: count, running: count, deferred: count, finished: count },
      closed,
    ),
    rows: Type.Array(row, { minItems: 1, maxItems: 24 }),
  },
  closed,
);
export type BatchReceipt = Static<typeof batchReceiptSchema>;
type BatchRow = BatchReceipt["rows"][number];

function malformed(): never {
  throw new AdLibraryClientError("malformed");
}

export function parseBatchAcknowledgement(value: unknown): BatchAcknowledgement {
  if (
    !Check(batchAcknowledgementSchema, value) ||
    !(Date.parse(value.deadline_at) <= Date.parse(value.expires_at))
  )
    return malformed();
  return value;
}

const platformSelectors = {
  google: ["domain", "advertiser_id"],
  meta: ["keyword", "domain", "page_id"],
  linkedin: ["keyword", "linkedin_url", "page_id", "payer", "account_owner"],
};
const emptyEvidence = {
  meta: "meta_exhausted_empty",
  google: "google_healthy_control",
  linkedin: "linkedin_no_results_marker",
};

function validEmpty(row: BatchRow): boolean {
  if (row.empty_evidence === null) return row.terminal_reason !== "verified_empty";
  const c = row.coverage;
  const queryScope = ["keyword", "payer", "account_owner"].includes(row.selector.kind);
  return (
    row.terminal_reason === "verified_empty" &&
    row.observed_at !== null &&
    row.empty_evidence === emptyEvidence[row.platform] &&
    (row.identity?.status === "resolved" ||
      (queryScope && row.identity?.status === "outside_scope")) &&
    c?.source_rows === 0 &&
    c.returned === 0 &&
    !c.provider_total &&
    c.dropped_rows === 0 &&
    c.unresolved_rows === 0 &&
    c.exhausted === true &&
    c.cursor_available === false &&
    c.page_failure === null &&
    c.truncation === null
  );
}

function validHistogram(values: Record<string, number>, inspected: number): boolean {
  return (
    Object.hasOwn(values, "unknown") &&
    Object.values(values).reduce((sum, n) => sum + n, 0) === inspected
  );
}

function validRow(row: BatchRow, position: number): boolean {
  if (
    row.position !== position ||
    !platformSelectors[row.platform].includes(row.selector.kind) ||
    (row.status === "finished") !== (row.terminal_reason !== null) ||
    (row.observed_at !== null && !Number.isFinite(Date.parse(row.observed_at))) ||
    !validEmpty(row)
  )
    return false;
  const c = row.coverage;
  if (
    c &&
    (c.returned > c.source_rows ||
      c.dropped_rows > c.source_rows ||
      c.unresolved_rows > c.source_rows ||
      (c.details && c.details.returned + c.details.failed > c.details.requested))
  )
    return false;
  const s = row.sample;
  if (
    s &&
    (!c ||
      s.inspected > c.returned ||
      s.previewed !== s.examples.length ||
      s.previewed > s.inspected ||
      !validHistogram(s.formats, s.inspected) ||
      !validHistogram(s.ctas, s.inspected))
  )
    return false;
  const followup = row.identity?.retry_with;
  if (!followup) return true;
  return (
    row.platform === "meta" &&
    row.country === followup.country &&
    row.filters.active_only === followup.active_only
  );
}

export function parseBatchReceipt(value: unknown, expectedBatchId?: string): BatchReceipt {
  if (!Check(batchReceiptSchema, value)) return malformed();
  const { batch_id, deadline_at, expires_at } = value;
  parseBatchAcknowledgement({ batch_id, deadline_at, expires_at });
  if (expectedBatchId !== undefined && batch_id !== expectedBatchId) return malformed();
  const counts = { pending: 0, running: 0, deferred: 0, finished: 0 };
  for (const [position, row] of value.rows.entries()) {
    if (!validRow(row, position)) return malformed();
    counts[row.status]++;
  }
  for (const status of Object.keys(counts) as (keyof typeof counts)[]) {
    if (counts[status] !== value.counts[status]) return malformed();
  }
  return value;
}

function formatHistogram(name: string, values: Record<string, number>, inspected: number): string {
  const known = Object.entries(values)
    .filter(([label]) => label !== "unknown")
    .map(([label, count]) => `${label}=${count}`)
    .join(", ");
  return `${name} among ${inspected} inspected, ${inspected - values.unknown} known, ${values.unknown} unknown${known ? ` (${known})` : ""}.`;
}

export function formatBatchReceipt(receipt: BatchReceipt): string {
  const counts = Object.entries(receipt.counts)
    .map(([state, n]) => `${n} ${state}`)
    .join(", ");
  const lines = [
    `Batch ${receipt.batch_id} · ${counts}`,
    `Work deadline ${receipt.deadline_at} · receipt expires ${receipt.expires_at}`,
  ];
  for (const row of receipt.rows) {
    const selector = `${row.selector.kind}=${JSON.stringify(row.selector.value)}`;
    lines.push(
      `[${row.position}] ${row.platform} ${selector} · ${row.country} ${JSON.stringify(row.filters)} · ${row.status}${row.terminal_reason ? ` (${row.terminal_reason})` : ""}`,
    );
    if (row.observed_at) lines.push(`Observed ${row.observed_at}.`);
    const id = row.identity;
    if (id) {
      lines.push(`Advertiser identity ${id.status}${id.reason ? ` (${id.reason})` : ""}.`);
      if (id.sample_truncated !== undefined)
        lines.push(`Identity sample truncated=${id.sample_truncated}.`);
      for (const [rank, c] of (id.candidates ?? []).entries()) {
        lines.push(
          `Candidate ${rank + 1}, page_id=${c.page_id}${c.page_name ? ` ${JSON.stringify(c.page_name)}` : ""}, ${c.votes} votes from ${c.ads} ads${c.landing_domains?.length ? `, ${c.landing_domains.join(", ")}` : ""}.`,
        );
      }
      if (id.retry_with) lines.push(`Tentative Meta follow-up ${JSON.stringify(id.retry_with)}.`);
    }
    if (row.empty_evidence)
      lines.push(`Verified empty for ${selector} in ${row.country} (${row.empty_evidence}).`);
    const c = row.coverage;
    if (c) {
      lines.push(
        `${c.source_rows} source rows, ${c.returned} returned, ${c.dropped_rows} dropped, ${c.unresolved_rows} unresolved. Provider total ${c.provider_total ?? "unknown"}.`,
      );
      lines.push(
        `Cursor available=${c.cursor_available ?? "unknown"}, exhausted=${c.exhausted ?? "unknown"}, page failure=${c.page_failure ?? "none"}, truncation=${c.truncation ?? "none"}.`,
      );
      if (c.details)
        lines.push(
          `Details ${c.details.returned} returned, ${c.details.failed} failed of ${c.details.requested} requested.`,
        );
    }
    const s = row.sample;
    if (s) {
      lines.push(
        `${s.inspected} inspected, ${s.previewed} previewed, summary truncated=${s.summary_truncated}.`,
        formatHistogram("Formats", s.formats, s.inspected),
        formatHistogram("CTAs", s.ctas, s.inspected),
      );
      for (const e of s.examples)
        lines.push(
          `Ad ${e.ad_id}${e.summary ? ` ${JSON.stringify(e.summary)}` : ""} · ${e.source_url}`,
        );
    }
  }
  return lines.join("\n");
}
