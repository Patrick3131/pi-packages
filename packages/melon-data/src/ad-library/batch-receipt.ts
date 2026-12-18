import { Type, type Static, type TSchema } from "typebox";
import { Check } from "typebox/value";
import { AdLibraryClientError } from "./transport.js";

const closed = { additionalProperties: false };
const nullable = <T extends TSchema>(schema: T) =>
  Type.Union([schema, Type.Null()]);
const count = Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER });
const text = (maxLength: number) => Type.String({ maxLength });
const reason = Type.String({ pattern: "^[a-z][a-z0-9_]{0,63}$" });
const dateTime = Type.String({
  maxLength: 40,
  pattern:
    "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$",
});
const batchId = Type.String({ pattern: "^[A-Za-z0-9_-]{1,128}$" });
export const isBatchId = (value: unknown): value is string =>
  Check(batchId, value);
export const batchAcknowledgementSchema = Type.Object(
  { batch_id: batchId, deadline_at: dateTime, expires_at: dateTime },
  closed,
);
export type BatchAcknowledgement = Static<typeof batchAcknowledgementSchema>;

// Only the documented first-page filters are returned to tool callers. Nullable
// LinkedIn filters and the server's effective page cap are part of the receipt.
const country = Type.String({ pattern: "^(?:[A-Z]{2}|ALL|anywhere)$" });
const filters = Type.Object(
  {
    active_only: Type.Optional(Type.Boolean()),
    media_type: Type.Optional(Type.Enum(["text", "image", "video", "all"])),
    max_ads: Type.Optional(count),
    payer: Type.Optional(nullable(text(200))),
    account_owner: Type.Optional(nullable(text(200))),
    date_option: Type.Optional(nullable(text(32))),
    start_date: Type.Optional(nullable(text(10))),
    end_date: Type.Optional(nullable(text(10))),
    sort: Type.Optional(Type.Enum(["newest", "oldest"])),
  },
  closed,
);
const pageId = Type.String({ pattern: "^[0-9]{1,32}$" });
const identity = Type.Object(
  {
    status: Type.Enum(["resolved", "unresolved", "ambiguous", "out_of_scope"]),
    page_id: nullable(pageId),
    page_name: nullable(text(500)),
    votes: nullable(count),
    total: nullable(count),
    sample_truncated: nullable(Type.Boolean()),
    evidence: nullable(Type.Enum(["landing_url", "card_url"])),
    candidates: nullable(
      Type.Array(
        Type.Object(
          {
            page_id: pageId,
            page_name: nullable(text(500)),
            votes: count,
            ads: count,
            landing_domains: Type.Array(text(253), { maxItems: 5 }),
          },
          closed,
        ),
        { maxItems: 5 },
      ),
    ),
    follow_up: nullable(
      Type.Object(
        { page_id: pageId, country, active_only: Type.Boolean() },
        closed,
      ),
    ),
  },
  closed,
);
const outcome = Type.Union([
  Type.Object({ kind: Type.Literal("result") }, closed),
  Type.Object({ kind: Type.Literal("disabled") }, closed),
  Type.Object(
    { kind: Type.Literal("error"), code: reason, reason: nullable(reason) },
    closed,
  ),
]);
const coverage = Type.Object(
  {
    returned: count,
    source_rows: count,
    unresolved_rows: count,
    dropped: count,
    provider_total: nullable(count),
    pages: count,
    failed_pages: count,
    complete: Type.Boolean(),
    has_next_cursor: Type.Boolean(),
    truncation: Type.Array(reason, { maxItems: 8 }),
  },
  closed,
);
const histogram = Type.Record(
  Type.String({ pattern: "^[^\\x00-\\x1f]{1,100}$" }),
  count,
  closed,
);
const findings = Type.Object(
  {
    inspected: count,
    previewed: Type.Integer({ minimum: 0, maximum: 5 }),
    summary_truncated: Type.Boolean(),
    formats: nullable(histogram),
    ctas: nullable(histogram),
    examples: Type.Array(
      Type.Object(
        {
          id: text(64),
          format: nullable(text(100)),
          cta: nullable(text(100)),
          headline: nullable(text(200)),
          first_shown: nullable(text(32)),
          source_url: nullable(
            Type.String({ pattern: "^https?://[^\\s]+$", maxLength: 512 }),
          ),
        },
        closed,
      ),
      { maxItems: 5 },
    ),
  },
  closed,
);
const rowSchema = Type.Object(
  {
    position: Type.Integer({ minimum: 0, maximum: 23 }),
    status: Type.Enum(["pending", "running", "deferred", "finished"]),
    platform: Type.Enum(["meta", "linkedin", "google"]),
    selector: Type.Object(
      {
        type: Type.Enum([
          "keyword",
          "domain",
          "page_id",
          "linkedin_url",
          "payer",
          "account_owner",
          "advertiser_id",
        ]),
        value: Type.String({ minLength: 1, maxLength: 253 }),
      },
      closed,
    ),
    country,
    filters,
    outcome: nullable(outcome),
    identity: nullable(identity),
    coverage: nullable(coverage),
    verified_empty: nullable(
      Type.Object(
        { verified: Type.Boolean(), evidence: nullable(reason) },
        closed,
      ),
    ),
    findings: nullable(findings),
  },
  closed,
);
const rows = Type.Array(rowSchema, { minItems: 1, maxItems: 24 });
const countByStatus = Type.Object(
  { pending: count, running: count, deferred: count, finished: count },
  closed,
);
export const batchReceiptSchema = Type.Object(
  { ...batchAcknowledgementSchema.properties, counts: countByStatus, rows },
  closed,
);
export type BatchReceipt = Static<typeof batchReceiptSchema>;
type BatchRow = Static<typeof rowSchema>;

const itemCount = Type.Integer({ minimum: 1, maximum: 24 });
const wireFields = {
  schema_version: Type.Literal("ad_library_batch.v1"),
  batch_id: batchId,
  deadline: dateTime,
  expiry: dateTime,
  status: Type.Enum(["pending", "finished"]),
};
const admissionSchema = Type.Object(
  { ...wireFields, status: Type.Literal("pending"), items: itemCount },
  closed,
);
const receiptSchema = Type.Object(
  {
    ...wireFields,
    counts: Type.Object(
      { items: itemCount, finished: count, failed: count },
      closed,
    ),
    rows,
  },
  closed,
);

function malformed(): never {
  throw new AdLibraryClientError("malformed");
}

export function isBatchAcknowledgement(
  value: unknown,
): value is BatchAcknowledgement {
  return (
    Check(batchAcknowledgementSchema, value) &&
    Date.parse(value.deadline_at) <= Date.parse(value.expires_at)
  );
}

function acknowledgement(wire: {
  batch_id: string;
  deadline: string;
  expiry: string;
}): BatchAcknowledgement {
  const ack = {
    batch_id: wire.batch_id,
    deadline_at: wire.deadline,
    expires_at: wire.expiry,
  };
  if (!isBatchAcknowledgement(ack)) return malformed();
  return ack;
}

export function parseBatchAcknowledgement(
  value: unknown,
  expectedItemCount?: number,
): BatchAcknowledgement {
  if (
    !Check(admissionSchema, value) ||
    (expectedItemCount !== undefined && value.items !== expectedItemCount)
  )
    return malformed();
  return acknowledgement(value);
}

const selectors = {
  meta: ["domain", "page_id", "keyword"],
  linkedin: ["page_id", "keyword", "linkedin_url", "payer", "account_owner"],
  google: ["domain", "advertiser_id"],
};
const emptyEvidence = {
  meta: "exhausted_empty_search",
  linkedin: "explicit_empty_marker",
  google: "healthy_control",
};

function validEmpty(row: BatchRow): boolean {
  if (!row.verified_empty?.verified) return true;
  const c = row.coverage;
  return (
    row.outcome?.kind === "result" &&
    row.verified_empty.evidence === emptyEvidence[row.platform] &&
    row.identity?.status !== "ambiguous" &&
    row.identity?.status !== "unresolved" &&
    (row.platform !== "meta" ||
      row.selector.type !== "domain" ||
      row.identity?.status === "resolved") &&
    c?.returned === 0 &&
    c.source_rows === 0 &&
    c.dropped === 0 &&
    c.unresolved_rows === 0 &&
    (c.provider_total === null || c.provider_total === 0) &&
    c.failed_pages === 0 &&
    (row.platform !== "meta" || (c.complete && !c.has_next_cursor))
  );
}

function validRow(row: BatchRow, index: number): boolean {
  if (
    row.position !== index ||
    !selectors[row.platform].includes(row.selector.type) ||
    (row.status === "finished") !== (row.outcome !== null) ||
    !validEmpty(row)
  )
    return false;
  const followup = row.identity?.follow_up;
  if (
    followup &&
    (row.platform !== "meta" ||
      followup.country !== row.country ||
      (row.filters.active_only !== undefined &&
        followup.active_only !== row.filters.active_only))
  )
    return false;
  const f = row.findings;
  if (!f) return true;
  if (
    !row.coverage ||
    f.inspected > row.coverage.returned ||
    f.previewed > f.inspected ||
    f.examples.length > f.previewed ||
    (!f.summary_truncated && f.previewed !== f.examples.length)
  )
    return false;
  return [f.formats, f.ctas].every((values) => {
    if (!values) return true;
    const total = Object.values(values).reduce((sum, n) => sum + n, 0);
    return f.summary_truncated ? total <= f.inspected : total === f.inspected;
  });
}

export function parseBatchReceipt(
  value: unknown,
  expectedBatchId?: string,
): BatchReceipt {
  if (
    !Check(receiptSchema, value) ||
    (expectedBatchId !== undefined && value.batch_id !== expectedBatchId)
  )
    return malformed();
  const counts = { pending: 0, running: 0, deferred: 0, finished: 0 };
  let failed = 0;
  for (const [index, row] of value.rows.entries()) {
    if (!validRow(row, index)) return malformed();
    counts[row.status]++;
    if (row.outcome?.kind === "error" || row.outcome?.kind === "disabled")
      failed++;
  }
  if (
    value.counts.items !== value.rows.length ||
    value.counts.finished !== counts.finished ||
    value.counts.failed !== failed ||
    (value.status === "finished") !== (counts.finished === value.rows.length)
  )
    return malformed();
  return { ...acknowledgement(value), counts, rows: value.rows };
}

function formatHistogram(
  name: string,
  values: Record<string, number> | null,
  inspected: number,
): string {
  if (values === null) return `${name} unavailable for ${inspected} inspected.`;
  const known = Object.entries(values).filter(([label]) => label !== "unknown");
  const n = known.reduce((sum, [, count]) => sum + count, 0);
  const unknown = values.unknown ?? 0;
  const omitted = inspected - n - unknown;
  const labels = known.map(([key, count]) => `${key}=${count}`).join(", ");
  return `${name} among ${inspected} inspected, ${n} known, ${unknown} unknown${omitted ? `, ${omitted} omitted` : ""}${labels ? ` (${labels})` : ""}.`;
}

export function formatBatchReceipt(receipt: BatchReceipt): string {
  const lines = [
    `Batch ${receipt.batch_id} · ${Object.entries(receipt.counts)
      .map(([k, n]) => `${n} ${k}`)
      .join(", ")}`,
    `Work deadline ${receipt.deadline_at} · receipt expires ${receipt.expires_at}`,
  ];
  for (const row of receipt.rows) {
    const selector = `${row.selector.type}=${JSON.stringify(row.selector.value)}`;
    const outcome =
      row.outcome?.kind === "error"
        ? [row.outcome.code, row.outcome.reason].filter(Boolean).join(", ")
        : row.outcome?.kind;
    lines.push(
      `[${row.position}] ${row.platform} ${selector} · ${row.country} ${JSON.stringify(row.filters)} · ${row.status}${outcome ? ` (${outcome})` : ""}`,
    );
    const id = row.identity;
    if (id) {
      lines.push(
        `Advertiser identity ${id.status}${id.page_id ? ` · page_id=${id.page_id}` : ""}${id.page_name ? ` ${JSON.stringify(id.page_name)}` : ""}.`,
      );
      if (id.votes !== null || id.total !== null || id.evidence)
        lines.push(
          `Identity votes ${id.votes ?? "unknown"} of ${id.total ?? "unknown"} · ${id.evidence ?? "unknown evidence"}.`,
        );
      if (id.sample_truncated !== null)
        lines.push(`Identity sample truncated=${id.sample_truncated}.`);
      for (const [rank, c] of (id.candidates ?? []).entries())
        lines.push(
          `Candidate ${rank + 1}, page_id=${c.page_id} ${JSON.stringify(c.page_name)}, ${c.votes} votes from ${c.ads} ads${c.landing_domains.length ? `, ${c.landing_domains.join(", ")}` : ""}.`,
        );
      if (id.follow_up)
        lines.push(
          `Tentative Meta follow-up ${JSON.stringify({ platform: "meta", ...id.follow_up })}.`,
        );
    }
    if (row.verified_empty)
      lines.push(
        `${row.verified_empty.verified ? "Verified empty" : "Empty result inconclusive"} for ${selector} in ${row.country} (${row.verified_empty.evidence ?? "evidence unavailable"}).`,
      );
    const c = row.coverage;
    if (c)
      lines.push(
        `${c.source_rows} source rows, ${c.returned} returned, ${c.dropped} dropped, ${c.unresolved_rows} unresolved. Provider total ${c.provider_total ?? "unknown"}.`,
        `${c.pages} pages, ${c.failed_pages} failed. Cursor available=${c.has_next_cursor}, complete=${c.complete}, truncation=${c.truncation.join(", ") || "none"}.`,
      );
    const f = row.findings;
    if (f) {
      lines.push(
        `${f.inspected} inspected, ${f.previewed} selected for preview, ${f.examples.length} ${f.examples.length === 1 ? "preview" : "previews"} shown, summary truncated=${f.summary_truncated}.`,
        formatHistogram("Formats", f.formats, f.inspected),
        formatHistogram("CTAs", f.ctas, f.inspected),
      );
      for (const e of f.examples)
        lines.push(
          [
            `Ad ${e.id}`,
            e.headline,
            e.format,
            e.cta,
            e.first_shown,
            e.source_url,
          ]
            .filter(Boolean)
            .join(" · "),
        );
    }
  }
  return lines.join("\n");
}
