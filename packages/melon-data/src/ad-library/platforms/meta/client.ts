import { AdLibraryClientError, postAdLibrary, record, type AdLibraryOptions } from "../../transport.js";
export { AdLibraryClientError, type AdLibraryOptions, type AdLibraryCandidate } from "../../transport.js";

export interface AdLibraryParams {
  keyword?: string;
  domain?: string;
  page_id?: string;
  country?: string;
  active_only?: boolean;
  max_ads?: number;
  timeout_ms?: number;
  cursor?: string;
}
export interface AdImage {
  original_image_url?: string | null;
  resized_image_url?: string | null;
  watermarked_resized_image_url?: string | null;
}
export interface AdVideo {
  video_hd_url?: string | null;
  video_sd_url?: string | null;
  video_preview_image_url?: string | null;
  watermarked_video_hd_url?: string | null;
  watermarked_video_sd_url?: string | null;
}
export interface AdCard extends AdImage, AdVideo {
  headline?: string | null;
  body?: string | null;
  description?: string | null;
  caption?: string | null;
  cta?: string | null;
  cta_type?: string | null;
  landing_url?: string | null;
  landing_domain?: string | null;
}
export interface AdLibraryAd {
  active?: boolean | null;
  archive_id: string;
  page_id: string | null;
  page_name: string | null;
  landing_url?: string | null;
  landing_domain?: string | null;
  images?: AdImage[];
  videos?: AdVideo[];
  cards?: AdCard[];
  creative_truncated?: boolean;
  template_fields?: Array<"headline" | "body" | "description">;
  representative_card_index?: number | null;
  [key: string]: unknown;
}
export interface AdLibraryAdvertiser {
  page_id: string;
  page_name?: string | null;
  ads: number;
  active: number;
  landing_domains?: string[];
}

export interface AdLibraryResult {
  id: string;
  provider: "meta_ad_library";
  mode: "keyword" | "page";
  query: string;
  country: string;
  active_only: boolean;
  ads: AdLibraryAd[];
  pages: Array<Record<string, unknown>>;
  resolved_page: {
    page_id: string;
    page_name: string | null;
    votes: number;
    total: number;
    pages_inspected: number;
    sample_truncated: boolean;
    evidence?: "landing_url" | "card_url" | null;
  } | null;
  advertisers?: AdLibraryAdvertiser[];
  max_ads_adjustment?: { requested: number; effective: 10 } | null;
  cap_reason?: "ad_limit" | "page_budget" | null;
  next_cursor?: string | null;
  complete?: boolean;
  dropped?: number;
  unresolved_rows?: number;
  observed_at?: string | null;
  coverage?: {
    complete: boolean;
    unique_ads: number | null;
    is_lower_bound: boolean;
    reason: "results_exhausted" | "inventory_limit" | "collection_incomplete";
    target_reached: boolean;
  } | null;
  failed_pages: Array<{ page: number; error_code: string }>;
  truncation: Array<"ad_cap" | "page_cap" | "page_failure">;
  partial: boolean;
  truncated: boolean;
  timings: { queue_ms: number; upstream_ms: number; total_ms: number };
}
export function adLibraryRequest(
  params: AdLibraryParams,
): Required<
  Pick<AdLibraryParams, "timeout_ms" | "max_ads" | "country" | "active_only">
> &
  AdLibraryParams {
  const p = { ...params };
  if (
    Object.keys(p).some(
      (k) =>
        ![
          "keyword",
          "domain",
          "page_id",
          "country",
          "active_only",
          "max_ads",
          "timeout_ms",
          "cursor",
        ].includes(k),
    )
  )
    throw new AdLibraryClientError("invalid_request");
  for (const key of ["keyword", "domain", "page_id"] as const) {
    if (p[key] !== undefined) {
      if (typeof p[key] !== "string")
        throw new AdLibraryClientError("invalid_request");
      p[key] = p[key]!.trim();
    }
  }
  if (
    [p.keyword, p.domain, p.page_id].filter((x) => x !== undefined).length !==
      1 ||
    (p.keyword !== undefined && (!p.keyword || p.keyword.length > 200)) ||
    (p.page_id !== undefined && !/^[0-9]{1,32}$/.test(p.page_id))
  )
    throw new AdLibraryClientError("invalid_request");
  if (p.domain !== undefined) {
    p.domain = p.domain.toLowerCase().replace(/^www\./, "");
    if (
      p.domain.length < 3 ||
      p.domain.length > 253 ||
      !p.domain.includes(".") ||
      p.domain
        .split(".")
        .some((x) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))
    )
      throw new AdLibraryClientError("invalid_request");
  }
  if (
    p.cursor !== undefined &&
    (typeof p.cursor !== "string" ||
      !/^[\x21-\x7e]{1,65536}$/.test(p.cursor) ||
      p.domain !== undefined)
  )
    throw new AdLibraryClientError("invalid_request");
  if (p.country !== undefined && typeof p.country !== "string")
    throw new AdLibraryClientError("invalid_request");
  const body = {
    ...p,
    country: (p.country ?? "US").trim().toUpperCase(),
    active_only: p.active_only ?? true,
    max_ads: p.max_ads === undefined ? 10 : p.max_ads,
    timeout_ms: p.timeout_ms ?? 120000,
  };
  if (
    !/^[A-Z]{2}$/.test(body.country) ||
    typeof body.active_only !== "boolean" ||
    !Number.isSafeInteger(body.max_ads) ||
    body.max_ads < 1 ||
    body.max_ads > 300 ||
    !Number.isSafeInteger(body.timeout_ms) ||
    body.timeout_ms < 5000 ||
    body.timeout_ms > 180000
  )
    throw new AdLibraryClientError("invalid_request");
  return body;
}
function parseResult(data: unknown, request: ReturnType<typeof adLibraryRequest>): AdLibraryResult {
  const requestedCap = request.max_ads;
  const fail = () => {
    throw new AdLibraryClientError("malformed");
  };
  if (!record(data)) return fail();
  const effectiveCap = Math.max(10, requestedCap);
  const adjustment = data.max_ads_adjustment;
  const validAdjustment = requestedCap < effectiveCap
    ? record(adjustment) &&
      adjustment.requested === requestedCap &&
      adjustment.effective === effectiveCap
    : adjustment == null;
  if (!validAdjustment) return fail();
  if (
    data.provider !== "meta_ad_library" ||
    !["keyword", "page"].includes(data.mode) ||
    typeof data.id !== "string" ||
    typeof data.query !== "string" ||
    typeof data.country !== "string" ||
    data.active_only !== request.active_only ||
    !Array.isArray(data.ads) ||
    data.ads.length > effectiveCap ||
    !data.ads.every(
      (a: unknown) =>
        record(a) &&
        typeof a.archive_id === "string" &&
        (a.active == null || typeof a.active === "boolean") &&
        !(request.active_only && a.active === false) &&
        (a.page_id === null || typeof a.page_id === "string") &&
        (a.page_name === null || typeof a.page_name === "string"),
    ) ||
    new Set(data.ads.map((a: AdLibraryAd) => a.archive_id)).size !==
      data.ads.length ||
    !Array.isArray(data.pages) ||
    !data.pages.every(record) ||
    !Array.isArray(data.failed_pages) ||
    !Array.isArray(data.truncation) ||
    data.truncation.some(
      (x: unknown) =>
        !["ad_cap", "page_cap", "page_failure"].includes(String(x)),
    ) ||
    typeof data.partial !== "boolean" ||
    typeof data.truncated !== "boolean" ||
    data.truncated !== data.truncation.length > 0 ||
    data.partial !== data.truncation.includes("page_failure") ||
    !record(data.timings) ||
    !["queue_ms", "upstream_ms", "total_ms"].every(
      (k) => Number.isFinite(data.timings[k]) && data.timings[k] >= 0,
    ) ||
    !(data.resolved_page === null || record(data.resolved_page)) ||
    (data.cap_reason != null &&
      !["ad_limit", "page_budget"].includes(String(data.cap_reason))) ||
    (data.advertisers !== undefined &&
      !(Array.isArray(data.advertisers) && data.advertisers.every(record))) ||
    (data.next_cursor !== undefined &&
      data.next_cursor !== null &&
      typeof data.next_cursor !== "string") ||
    (data.complete !== undefined && typeof data.complete !== "boolean") ||
    (data.dropped !== undefined &&
      !(Number.isSafeInteger(data.dropped) && data.dropped >= 0))
  )
    return fail();
  const result = data as AdLibraryResult;
  const expected = request.page_id ?? (request.domain ? result.resolved_page?.page_id : undefined);
  if (result.ads.length && (request.page_id || request.domain) &&
      (typeof expected !== "string" || !/^\d{1,32}$/.test(expected) ||
       result.ads.some((ad) => ad.page_id !== expected))) return fail();
  if (result.observed_at != null && (typeof result.observed_at !== "string" ||
      !Number.isFinite(Date.parse(result.observed_at)))) return fail();
  const unresolved = result.unresolved_rows;
  if (unresolved !== undefined && (!Number.isSafeInteger(unresolved) || unresolved < 0))
    return fail();
  const evidence = result.coverage;
  if (evidence != null) {
    const total = result.ads.length;
    const complete = evidence.complete;
    if (!record(evidence) || typeof complete !== "boolean" ||
        typeof evidence.target_reached !== "boolean" ||
        evidence.unique_ads !== (total || complete ? total : null) ||
        evidence.is_lower_bound !== (total > 0 && !complete) ||
        !["results_exhausted","inventory_limit","collection_incomplete"].includes(evidence.reason) ||
        complete !== (evidence.reason === "results_exhausted") ||
        (complete && (!result.complete || !evidence.target_reached || result.next_cursor ||
          result.partial || result.truncated || result.failed_pages.length || unresolved || result.dropped)))
      return fail();
  }
  return result;
}
export async function searchAdLibrary(
  params: AdLibraryParams,
  options: AdLibraryOptions = {},
): Promise<AdLibraryResult> {
  if (options.signal?.aborted) throw new DOMException("Ad library cancelled.", "AbortError");
  const body = adLibraryRequest(params);
  return parseResult(await postAdLibrary("/v1/ad-library/meta/search", body, options), body);
}
export function adsForAdvertiser(
  params: Omit<AdLibraryParams, "keyword">,
  options?: AdLibraryOptions,
): Promise<AdLibraryResult> {
  if (
    !(params.domain !== undefined || params.page_id !== undefined) ||
    "keyword" in params
  )
    throw new AdLibraryClientError("invalid_request");
  return searchAdLibrary(params, options);
}
export { formatAdLibrary } from "./format.js";
