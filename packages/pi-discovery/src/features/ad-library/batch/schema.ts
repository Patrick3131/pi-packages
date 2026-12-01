import { Type, type Static } from "typebox";
import { Check } from "typebox/value";
import { AdLibraryClientError, record } from "../transport.js";
import { validCompanyReference } from "../platforms/linkedin/schema.js";

/**
 * Client-side mirror of the Ad Library batch wire contract v1. Key names are
 * verbatim; every item keeps its platform's selector and filter rules, and the
 * pilot takes exactly one first page per item (no cursors, no caller page
 * limits, no detail enrichment).
 */
export const AD_LIBRARY_BATCH_SCHEMA_VERSION = "ad_library_batch.v1";
export const AD_LIBRARY_BATCH_MAX_ITEMS = 24;

const isoDate = Type.String({ pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" });
const uuid =
  "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$";
/** Opaque server receipt ids still stay URL-safe so reads never build paths. */
const batchIdPattern = "^[A-Za-z0-9_-]{1,128}$";

export const metaBatchItem = Type.Object(
  {
    platform: Type.Literal("meta"),
    keyword: Type.Optional(Type.String({ minLength: 1, maxLength: 200 })),
    domain: Type.Optional(Type.String({ minLength: 3, maxLength: 253 })),
    page_id: Type.Optional(Type.String({ pattern: "^[0-9]{1,32}$" })),
    country: Type.Optional(
      Type.String({ pattern: "^[A-Za-z]{2}$", description: "ISO 3166-1 alpha-2 lookup country (default US)." }),
    ),
    active_only: Type.Optional(Type.Boolean()),
  },
  {
    additionalProperties: false,
    description:
      "Meta: exactly one of keyword (1-200 chars), domain (3-253) or page_id (1-32 digits).",
  },
);

export const linkedinBatchItem = Type.Object(
  {
    platform: Type.Literal("linkedin"),
    keyword: Type.Optional(Type.String({ minLength: 1, maxLength: 200 })),
    page_id: Type.Optional(Type.String({ pattern: "^[0-9]{1,32}$" })),
    linkedin_url: Type.Optional(Type.String({ minLength: 1, maxLength: 253 })),
    payer: Type.Optional(Type.String({ minLength: 1, maxLength: 200 })),
    account_owner: Type.Optional(Type.String({ minLength: 1, maxLength: 200 })),
    country: Type.Optional(
      Type.String({
        pattern: "^([A-Za-z]{2}|[Aa][Ll]{Ll})$",
        description: "ISO 3166-1 alpha-2 or ALL (default US).",
      }),
    ),
    date_option: Type.Optional(
      Type.Union([
        Type.Literal("past-30-days"),
        Type.Literal("past-6-months"),
        Type.Literal("past-year"),
        Type.Literal("custom-date-range"),
        Type.Null(),
      ]),
    ),
    start_date: Type.Optional(isoDate),
    end_date: Type.Optional(isoDate),
    sort: Type.Optional(Type.Union([Type.Literal("newest"), Type.Literal("oldest")])),
  },
  {
    additionalProperties: false,
    description:
      "LinkedIn: at most one of page_id, linkedin_url or keyword, plus optional payer/account_owner/country/date/sort filters. At least one selector or filter is required.",
  },
);

export const googleBatchItem = Type.Object(
  {
    platform: Type.Literal("google"),
    domain: Type.Optional(Type.String({ minLength: 3, maxLength: 253 })),
    advertiser_id: Type.Optional(
      Type.String({ pattern: "^AR[0-9]{6,32}$", description: "Ads Transparency Center advertiser id." }),
    ),
    country: Type.Optional(
      Type.String({
        pattern: "^([A-Za-z]{2}|[Aa][Nn][Yy][Ww][Hh][Ee][Rr][Ee])$",
        description: "ISO 3166-1 alpha-2 or anywhere (default anywhere).",
      }),
    ),
    media_type: Type.Optional(
      Type.Union([Type.Literal("text"), Type.Literal("image"), Type.Literal("video"), Type.Literal("all")]),
    ),
  },
  {
    additionalProperties: false,
    description:
      "Google: exactly one of domain (3-253) or advertiser_id (AR plus 6-32 digits).",
  },
);

const batchItem = Type.Union([metaBatchItem, linkedinBatchItem, googleBatchItem]);

export const adLibraryBatchParameters = Type.Union([
  Type.Object(
    {
      items: Type.Array(batchItem, {
        minItems: 1,
        maxItems: AD_LIBRARY_BATCH_MAX_ITEMS,
        description: "Submit 1-24 first-page lookups as one batch.",
      }),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      batch_id: Type.String({
        pattern: batchIdPattern,
        description:
          "Read one existing batch receipt. A read can never start a scan.",
      }),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      submission_key: Type.String({
        pattern: uuid,
        description:
          "Recover a possibly lost submission by its idempotency key. A miss never admits a new batch.",
      }),
    },
    { additionalProperties: false },
  ),
]);
export type AdLibraryBatchToolParams = Static<typeof adLibraryBatchParameters>;

const selectorSchema = Type.Object({ type: Type.String(), value: Type.String() });
const candidateSchema = Type.Object({
  page_id: Type.String(),
  page_name: Type.Union([Type.String(), Type.Null()]),
  votes: Type.Integer({ minimum: 0 }),
  ads: Type.Integer({ minimum: 0 }),
  landing_domains: Type.Array(Type.String()),
});
const identitySchema = Type.Object({
  status: Type.Union([
    Type.Literal("resolved"),
    Type.Literal("ambiguous"),
    Type.Literal("unresolved"),
    Type.Literal("out_of_scope"),
  ]),
  page_id: Type.Union([Type.String(), Type.Null()]),
  page_name: Type.Union([Type.String(), Type.Null()]),
  votes: Type.Union([Type.Integer(), Type.Null()]),
  total: Type.Union([Type.Integer(), Type.Null()]),
  sample_truncated: Type.Union([Type.Boolean(), Type.Null()]),
  evidence: Type.Union([Type.Literal("landing_url"), Type.Literal("card_url"), Type.Null()]),
  candidates: Type.Union([Type.Array(candidateSchema, { maxItems: 5 }), Type.Null()]),
  follow_up: Type.Union([
    Type.Object({
      page_id: Type.String(),
      country: Type.String(),
      active_only: Type.Boolean(),
    }),
    Type.Null(),
  ]),
});
const outcomeSchema = Type.Union([
  Type.Null(),
  Type.Object({ kind: Type.Literal("result") }),
  Type.Object({
    kind: Type.Literal("error"),
    code: Type.String(),
    reason: Type.Union([Type.String(), Type.Null()]),
  }),
  Type.Object({ kind: Type.Literal("disabled") }),
]);
const coverageSchema = Type.Object({
  returned: Type.Integer({ minimum: 0 }),
  source_rows: Type.Integer({ minimum: 0 }),
  unresolved_rows: Type.Integer({ minimum: 0 }),
  dropped: Type.Integer({ minimum: 0 }),
  provider_total: Type.Union([Type.Integer({ minimum: 0 }), Type.Null()]),
  pages: Type.Integer({ minimum: 0 }),
  failed_pages: Type.Integer({ minimum: 0 }),
  complete: Type.Boolean(),
  has_next_cursor: Type.Boolean(),
  truncation: Type.Array(Type.String()),
});
const verifiedEmptySchema = Type.Object({
  verified: Type.Boolean(),
  evidence: Type.Union([Type.String(), Type.Null()]),
});
const exampleSchema = Type.Object({
  id: Type.String(),
  format: Type.Union([Type.String(), Type.Null()]),
  cta: Type.Union([Type.String(), Type.Null()]),
  headline: Type.Union([Type.String(), Type.Null()]),
  first_shown: Type.Union([Type.String(), Type.Null()]),
  source_url: Type.Union([Type.String(), Type.Null()]),
});
const findingsSchema = Type.Object({
  inspected: Type.Integer({ minimum: 0 }),
  previewed: Type.Integer({ minimum: 0 }),
  summary_truncated: Type.Boolean(),
  formats: Type.Record(Type.String(), Type.Integer({ minimum: 0 })),
  ctas: Type.Union([Type.Record(Type.String(), Type.Integer({ minimum: 0 })), Type.Null()]),
  examples: Type.Array(exampleSchema, { maxItems: 5 }),
});
const rowSchema = Type.Object({
  position: Type.Integer(),
  status: Type.Union([
    Type.Literal("pending"),
    Type.Literal("running"),
    Type.Literal("deferred"),
    Type.Literal("finished"),
  ]),
  platform: Type.Union([
    Type.Literal("meta"),
    Type.Literal("linkedin"),
    Type.Literal("google"),
  ]),
  selector: selectorSchema,
  country: Type.String(),
  filters: Type.Record(Type.String(), Type.Unknown()),
  outcome: outcomeSchema,
  identity: Type.Union([identitySchema, Type.Null()]),
  coverage: Type.Union([coverageSchema, Type.Null()]),
  verified_empty: Type.Union([verifiedEmptySchema, Type.Null()]),
  findings: Type.Union([findingsSchema, Type.Null()]),
});

/** 202 admission receipt: durable admission happened, work has not finished. */
export const adLibraryBatchAdmission = Type.Object({
  schema_version: Type.Literal(AD_LIBRARY_BATCH_SCHEMA_VERSION),
  batch_id: Type.String({ pattern: batchIdPattern }),
  deadline: Type.String(),
  expiry: Type.String(),
  items: Type.Integer({ minimum: 1, maximum: AD_LIBRARY_BATCH_MAX_ITEMS }),
  status: Type.Union([Type.Literal("pending"), Type.Literal("finished")]),
});
export type AdLibraryBatchAdmission = Static<typeof adLibraryBatchAdmission>;

/** Full receipt read: every row is present, ordered by its original position. */
export const adLibraryBatchReceipt = Type.Object({
  schema_version: Type.Literal(AD_LIBRARY_BATCH_SCHEMA_VERSION),
  batch_id: Type.String({ pattern: batchIdPattern }),
  deadline: Type.String(),
  expiry: Type.String(),
  status: Type.Union([Type.Literal("pending"), Type.Literal("finished")]),
  counts: Type.Object({
    items: Type.Integer({ minimum: 1, maximum: AD_LIBRARY_BATCH_MAX_ITEMS }),
    finished: Type.Integer({ minimum: 0 }),
    failed: Type.Integer({ minimum: 0 }),
  }),
  rows: Type.Array(rowSchema, { maxItems: AD_LIBRARY_BATCH_MAX_ITEMS }),
});
export type AdLibraryBatchReceipt = Static<typeof adLibraryBatchReceipt>;
export type AdLibraryBatchRow = Static<typeof rowSchema>;
export type AdLibraryBatchIdentity = Static<typeof identitySchema>;
export type AdLibraryBatchCoverage = Static<typeof coverageSchema>;
export type AdLibraryBatchFindings = Static<typeof findingsSchema>;

export const adLibraryBatchDefinition = {
  name: "ad_library_batch",
  label: "Ad Library batch",
  description:
    "Submit 1-24 first-page Ad Library lookups (Meta, LinkedIn, Google) as one batch and read its shared receipt, or read an existing receipt with batch_id or recover a lost submission with submission_key. One results page per item; receipt reads never start provider scans.",
  parameters: adLibraryBatchParameters,
  outputSchema: Type.Object({
    status: Type.Union([
      Type.Literal("pending"),
      Type.Literal("finished"),
      Type.Literal("not_found"),
      Type.Literal("error"),
    ]),
    submission_key: Type.Optional(Type.String()),
    response: Type.Optional(
      Type.Union([adLibraryBatchAdmission, adLibraryBatchReceipt]),
    ),
    error: Type.Optional(
      Type.Object({ code: Type.String() }, { additionalProperties: true }),
    ),
  }),
};

// --- Normalized request items -------------------------------------------------

export type NormalizedMetaItem = {
  platform: "meta";
  keyword?: string;
  domain?: string;
  page_id?: string;
  country: string;
  active_only: boolean;
};
export type NormalizedLinkedinItem = {
  platform: "linkedin";
  keyword?: string;
  page_id?: string;
  linkedin_url?: string;
  payer?: string;
  account_owner?: string;
  country: string;
  date_option:
    | "past-30-days"
    | "past-6-months"
    | "past-year"
    | "custom-date-range"
    | null;
  start_date?: string;
  end_date?: string;
  sort: "newest" | "oldest";
};
export type NormalizedGoogleItem = {
  platform: "google";
  domain?: string;
  advertiser_id?: string;
  country: string;
  media_type: "text" | "image" | "video" | "all";
};
export type NormalizedBatchItem =
  | NormalizedMetaItem
  | NormalizedLinkedinItem
  | NormalizedGoogleItem;

const META_KEYS = ["platform", "keyword", "domain", "page_id", "country", "active_only"];
const LINKEDIN_KEYS = [
  "platform",
  "keyword",
  "page_id",
  "linkedin_url",
  "payer",
  "account_owner",
  "country",
  "date_option",
  "start_date",
  "end_date",
  "sort",
];
const GOOGLE_KEYS = ["platform", "domain", "advertiser_id", "country", "media_type"];

function optionalText(
  raw: Record<string, unknown>,
  key: string,
  cap: number,
): { value?: string; error?: string } {
  const v = raw[key];
  if (v === undefined || v === null) return {};
  if (typeof v !== "string") return { error: `${key} must be a string.` };
  const value = v.trim();
  if (!value || value.length > cap)
    return { error: `${key} must be 1-${cap} characters after trimming.` };
  return { value };
}

function hostname(raw: Record<string, unknown>, key: string): { value?: string; error?: string } {
  const v = raw[key];
  if (v === undefined) return {};
  if (typeof v !== "string") return { error: `${key} must be a bare hostname.` };
  const domain = v.trim().toLowerCase().replace(/^www\./, "");
  if (
    domain.length < 3 ||
    domain.length > 253 ||
    !domain.includes(".") ||
    domain.split(".").some((x) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))
  )
    return { error: `${key} must be a bare website hostname like example.com.` };
  return { value: domain };
}

function digits(raw: Record<string, unknown>, key: string, cap: number): { value?: string; error?: string } {
  const v = raw[key];
  if (v === undefined) return {};
  if (typeof v !== "string" || !new RegExp(`^[0-9]{1,${cap}}$`).test(v))
    return { error: `${key} must be 1-${cap} digits.` };
  return { value: v };
}

function normalizeMetaItem(raw: Record<string, unknown>): NormalizedMetaItem | string {
  const foreign = Object.keys(raw).find((k) => !META_KEYS.includes(k));
  if (foreign)
    return `${foreign} is not supported on Meta; use keyword, domain or page_id.`;
  const keyword = optionalText(raw, "keyword", 200);
  if (keyword.error) return keyword.error;
  const domain = hostname(raw, "domain");
  if (domain.error) return domain.error;
  const page_id = digits(raw, "page_id", 32);
  if (page_id.error) return page_id.error;
  const selectors = [keyword.value, domain.value, page_id.value].filter(
    (x) => x !== undefined,
  );
  if (selectors.length !== 1)
    return "For Meta, supply exactly one of keyword, domain or page_id.";
  if (raw.active_only !== undefined && typeof raw.active_only !== "boolean")
    return "active_only must be a boolean.";
  const country = raw.country === undefined ? "US" : String(raw.country);
  if (!/^[A-Za-z]{2}$/.test(country))
    return "Meta country must be a two-letter ISO 3166-1 code.";
  return {
    platform: "meta",
    ...(keyword.value !== undefined ? { keyword: keyword.value } : {}),
    ...(domain.value !== undefined ? { domain: domain.value } : {}),
    ...(page_id.value !== undefined ? { page_id: page_id.value } : {}),
    country: country.toUpperCase(),
    active_only: raw.active_only ?? true,
  };
}

function normalizeLinkedinItem(
  raw: Record<string, unknown>,
): NormalizedLinkedinItem | string {
  const foreign = Object.keys(raw).find((k) => !LINKEDIN_KEYS.includes(k));
  if (foreign)
    return `${foreign} is not supported on LinkedIn; use keyword, page_id, linkedin_url or the payer/account_owner/date filters.`;
  const keyword = optionalText(raw, "keyword", 200);
  if (keyword.error) return keyword.error;
  const page_id = digits(raw, "page_id", 32);
  if (page_id.error) return page_id.error;
  const url = optionalText(raw, "linkedin_url", 253);
  if (url.error) return url.error;
  if (url.value !== undefined && !validCompanyReference(url.value))
    return "linkedin_url must be a company slug or company URL; use account_owner for a display name.";
  const payer = optionalText(raw, "payer", 200);
  if (payer.error) return payer.error;
  const owner = optionalText(raw, "account_owner", 200);
  if (owner.error) return owner.error;
  const selectors = [keyword.value, page_id.value, url.value].filter(
    (x) => x !== undefined,
  );
  if (selectors.length > 1)
    return "Choose at most one LinkedIn keyword, page_id or linkedin_url.";
  if (
    ![...selectors, payer.value, owner.value].some((x) => x !== undefined)
  )
    return "Supply a LinkedIn keyword, page_id, linkedin_url, payer or account_owner.";
  const countryRaw = raw.country === undefined ? "US" : String(raw.country);
  if (!/^([A-Za-z]{2}|ALL)$/i.test(countryRaw.trim()))
    return "LinkedIn country must be a two-letter ISO 3166-1 code or ALL.";
  const country =
    countryRaw.trim().toUpperCase() === "ALL" ? "ALL" : countryRaw.trim().toUpperCase();
  const date_option = raw.date_option;
  if (
    date_option !== undefined &&
    date_option !== null &&
    !["past-30-days", "past-6-months", "past-year", "custom-date-range"].includes(
      date_option as string,
    )
  )
    return "date_option must be past-30-days, past-6-months, past-year, custom-date-range or null.";
  const start_date = raw.start_date;
  const end_date = raw.end_date;
  if (date_option === "custom-date-range") {
    if (typeof start_date !== "string" || typeof end_date !== "string")
      return "Supply both start_date and end_date with date_option custom-date-range.";
    const dates = [start_date, end_date].map((v) => new Date(v + "T00:00:00Z"));
    if (
      dates.some(
        (d, i) =>
          !Number.isFinite(d.getTime()) ||
          d.toISOString().slice(0, 10) !== [start_date, end_date][i],
      ) ||
      start_date > end_date ||
      end_date >= new Date().toISOString().slice(0, 10) ||
      dates[1].getTime() - dates[0].getTime() > 363 * 86400000
    )
      return "Use valid, ordered dates ending before today and spanning at most 364 days inclusive.";
  } else if (start_date !== undefined || end_date !== undefined)
    return "start_date and end_date require date_option custom-date-range.";
  if (
    raw.sort !== undefined &&
    !["newest", "oldest"].includes(raw.sort as string)
  )
    return "sort must be newest or oldest.";
  return {
    platform: "linkedin",
    ...(keyword.value !== undefined ? { keyword: keyword.value } : {}),
    ...(page_id.value !== undefined ? { page_id: page_id.value } : {}),
    ...(url.value !== undefined ? { linkedin_url: url.value } : {}),
    ...(payer.value !== undefined ? { payer: payer.value } : {}),
    ...(owner.value !== undefined ? { account_owner: owner.value } : {}),
    country,
    date_option:
      (date_option as NormalizedLinkedinItem["date_option"]) ?? null,
    ...(start_date !== undefined ? { start_date } : {}),
    ...(end_date !== undefined ? { end_date } : {}),
    sort: (raw.sort as "newest" | "oldest") ?? "newest",
  };
}

function normalizeGoogleItem(
  raw: Record<string, unknown>,
): NormalizedGoogleItem | string {
  const foreign = Object.keys(raw).find((k) => !GOOGLE_KEYS.includes(k));
  if (foreign)
    return `${foreign} is not supported on Google; use domain or advertiser_id.`;
  const domain = hostname(raw, "domain");
  if (domain.error) return domain.error;
  const advertiserRaw = raw.advertiser_id;
  if (
    advertiserRaw !== undefined &&
    (typeof advertiserRaw !== "string" || !/^AR[0-9]{6,32}$/.test(advertiserRaw))
  )
    return "Google advertiser_id is AR followed by 6-32 digits.";
  if ([domain.value, advertiserRaw].filter((x) => x !== undefined).length !== 1)
    return "For Google, supply exactly one of domain or advertiser_id.";
  const countryRaw =
    raw.country === undefined ? "anywhere" : String(raw.country).trim();
  const country =
    countryRaw.toLowerCase() === "anywhere"
      ? "anywhere"
      : /^[A-Za-z]{2}$/.test(countryRaw)
        ? countryRaw.toUpperCase()
        : undefined;
  if (country === undefined)
    return "Google country must be a two-letter ISO 3166-1 code or anywhere.";
  if (
    raw.media_type !== undefined &&
    !["text", "image", "video", "all"].includes(raw.media_type as string)
  )
    return "media_type must be text, image, video or all.";
  return {
    platform: "google",
    ...(domain.value !== undefined ? { domain: domain.value } : {}),
    ...(advertiserRaw !== undefined ? { advertiser_id: advertiserRaw } : {}),
    country,
    media_type: (raw.media_type as NormalizedGoogleItem["media_type"]) ?? "all",
  };
}

function normalizeBatchItem(raw: unknown): NormalizedBatchItem | string {
  if (!record(raw)) return "Each item must be an object with a platform.";
  if (raw.platform === "meta") return normalizeMetaItem(raw);
  if (raw.platform === "linkedin") return normalizeLinkedinItem(raw);
  if (raw.platform === "google") return normalizeGoogleItem(raw);
  return "Each item needs platform meta, linkedin or google.";
}

function normalizeItems(items: unknown): {
  ok: NormalizedBatchItem[];
  error?: string;
} {
  if (!Array.isArray(items))
    return { ok: [], error: "items must be an array of 1-24 lookup objects." };
  if (items.length < 1 || items.length > AD_LIBRARY_BATCH_MAX_ITEMS)
    return {
      ok: [],
      error: `A batch takes 1 to ${AD_LIBRARY_BATCH_MAX_ITEMS} items; got ${items.length}.`,
    };
  const ok: NormalizedBatchItem[] = [];
  for (const [index, raw] of items.entries()) {
    const item = normalizeBatchItem(raw);
    if (typeof item === "string")
      return { ok: [], error: `Item ${index + 1}: ${item}` };
    ok.push(item);
  }
  return { ok };
}

/** Friendly guidance for schema-valid but semantically invalid params. */
export function batchCorrection(params: {
  items?: unknown;
  batch_id?: unknown;
  submission_key?: unknown;
}): string | undefined {
  if (params.items !== undefined) return normalizeItems(params.items).error;
  if (params.batch_id !== undefined)
    return typeof params.batch_id === "string" &&
      new RegExp(batchIdPattern).test(params.batch_id)
      ? undefined
      : "batch_id is the opaque receipt id from a submission or poll.";
  if (params.submission_key !== undefined)
    return typeof params.submission_key === "string" &&
      new RegExp(uuid, "i").test(params.submission_key)
      ? undefined
      : "submission_key is the UUID idempotency key recorded with a submission.";
  return "Supply items (1-24 lookups), batch_id or submission_key.";
}

/** Wire mirror: throws on any invalid batch body before a send happens. */
export function normalizeBatchItems(items: unknown): NormalizedBatchItem[] {
  const { ok, error } = normalizeItems(items);
  if (error) throw new AdLibraryClientError("invalid_request");
  return ok;
}

// --- Receipt validation -------------------------------------------------------

const isIsoZ = (value: string) =>
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value) &&
  Number.isFinite(Date.parse(value));

/** Validate a 202 admission receipt against the admitted item count. */
export function parseAdmissionReceipt(
  data: unknown,
  itemCount?: number,
): AdLibraryBatchAdmission {
  if (!Check(adLibraryBatchAdmission, data) || !isIsoZ(data.deadline) || !isIsoZ(data.expiry))
    throw new AdLibraryClientError("malformed");
  if (itemCount !== undefined && data.items !== itemCount)
    throw new AdLibraryClientError("malformed");
  return data;
}

/** Validate a full receipt: every row present, ordered by original position. */
export function parseBatchReceipt(data: unknown): AdLibraryBatchReceipt {
  if (!Check(adLibraryBatchReceipt, data) || !isIsoZ(data.deadline) || !isIsoZ(data.expiry))
    throw new AdLibraryClientError("malformed");
  const { rows, counts } = data;
  if (
    rows.length !== counts.items ||
    rows.some((row, i) => i > 0 && row.position <= rows[i - 1].position) ||
    counts.finished > counts.items ||
    counts.failed > counts.items
  )
    throw new AdLibraryClientError("malformed");
  return data;
}
