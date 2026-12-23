import { environment, resolveAdLibraryConfig } from "../config.js";

export interface AdLibraryCandidate {
  page_id: string;
  page_name?: string | null;
  votes: number;
  ads: number;
  landing_domains?: string[];
}
export interface AdLibraryOptions {
  signal?: AbortSignal;
  env?: NodeJS.ProcessEnv;
  fetch?: typeof fetch;
}
// Shape check, not an enumeration: a new server reason must not require a
// tool republish to reach the model.
const isReason = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z][a-z0-9_]{0,31}$/.test(value);
const codes = new Set([
  "invalid_request",
  ...[
    "disabled",
    "page_not_found",
    "ad_not_found",
    "page_ambiguous",
    "queue_full",
    "rate_limited",
    "blocked",
    "upstream",
    "timeout",
  ].map((c) => "ad_library_" + c),
]);
type Validation = { reason: string; field?: string; latest?: string };

function readValidation(value: unknown): Validation | undefined {
  if (!record(value)) return;
  const { field, reason, latest } = value;
  if (reason === "before_today_utc" && field === "end_date" &&
      typeof latest === "string" && /^\d{4}-\d{2}-\d{2}$/.test(latest) &&
      Number.isFinite(Date.parse(latest)) &&
      new Date(latest).toISOString().slice(0, 10) === latest)
    return { field, reason, latest };
  if (reason === "date_window" && field === "end_date") return { field, reason };
  if (!["invalid_value", "required", "unexpected_field", "invalid_json"].includes(reason)) return;
  const fields = ["keyword", "country", "date_option", "start_date", "end_date", "max_ads",
    "include_details", "include_transparency", "sort", "cursor", "page_id", "ad_id",
    "linkedin_url", "domain", "timeout_ms"];
  return fields.includes(field) ? { reason, field } : { reason };
}

function validationMessage(issue: Validation) {
  if (issue.reason === "before_today_utc")
    return `LinkedIn end_date must be before today (UTC). Use ${issue.latest} or earlier.`;
  if (issue.reason === "date_window")
    return "Use ordered LinkedIn dates spanning at most 364 days inclusive.";
  if (issue.reason === "unexpected_field") return "Remove unsupported fields.";
  if (issue.reason === "invalid_json") return "Check the JSON syntax.";
  if (issue.field) return issue.reason === "required"
    ? `Missing required field ${issue.field}.` : `Invalid value for ${issue.field}.`;
  return "Check the required fields and their formats.";
}

export class AdLibraryClientError extends Error {
  constructor(
    public code: string,
    public status?: number,
    public serverCode?: string,
    public requestId?: string,
    public retryAfterMs?: number,
    public candidates?: AdLibraryCandidate[],
    public retryWith?: { page_id: string },
    public reason?: string,
    public stage?: string,
    public resolvedPageId?: string,
    public attempts?: number,
    public upstreamStatusCounts?: Record<string, number>,
    public retrySameCursor = false,
    public validation?: Validation,
  ) {
    const detail = validation ? " " + validationMessage(validation) : "";
    const reference = requestId && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(requestId)
      ? ` Request: ${requestId}.` : "";
    super(`Ad library request failed (${code}).${detail}${reference}`);
    this.name = "AdLibraryClientError";
  }
}
export const record = (x: unknown): x is Record<string, any> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
function validStatuses(
  value: unknown,
  attempts: number,
): value is Record<string, number> {
  if (
    !record(value) ||
    !Number.isInteger(attempts) ||
    attempts < 0 ||
    attempts > 6
  )
    return false;
  const entries = Object.entries(value);
  return (
    entries.length <= attempts &&
    entries.every(
      ([key, n]) => /^[1-5]\d{2}$/.test(key) && Number.isInteger(n) && n > 0,
    ) &&
    entries.reduce((sum, [, n]) => sum + n, 0) <= attempts
  );
}

export function formatAttempts(
  attempts?: number | null,
  statuses?: Record<string, number> | null,
) {
  if (attempts == null) return "";
  const counts = Object.entries(statuses ?? {})
    .map(([code, n]) => `HTTP ${code} × ${n}`)
    .join(", ");
  return ` ${attempts} attempt${attempts === 1 ? "" : "s"}${counts ? " (" + counts + ")" : ""}.`;
}

export async function postAdLibrary(
  path:
    | "/v1/ad-library/meta/search"
    | "/v1/ad-library/linkedin/search"
    | "/v1/ad-library/linkedin/detail"
    | "/v1/ad-library/google/search",
  body: { timeout_ms?: number },
  options: AdLibraryOptions,
): Promise<unknown> {
  const abort = () => new DOMException("Ad library cancelled.", "AbortError");
  if (options.signal?.aborted) throw abort();
  let config: { baseUrl: string; timeoutMs: number };
  try {
    config = resolveAdLibraryConfig(environment(options.env));
  } catch {
    throw new AdLibraryClientError("invalid_request");
  }
  const serverDefaultMs =
    path === "/v1/ad-library/linkedin/search" ? 180000 : 120000;
  const timeout = Math.max(
    config.timeoutMs,
    (body.timeout_ms ?? serverDefaultMs) + 10000,
  );
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort(abort());
  options.signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeout);
  try {
    const response = await (options.fetch ?? fetch)(config.baseUrl + path, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      if (response.ok) throw new AdLibraryClientError("malformed");
    }
    if (controller.signal.aborted) throw new AdLibraryClientError("timeout");
    if (!response.ok) {
      const e = record(data) && record(data.error) ? data.error : {};
      const known = codes.has(e.code) ? e.code : undefined;
      const rid =
        typeof e.request_id === "string" &&
        /^[a-zA-Z0-9_-]{1,80}$/.test(e.request_id)
          ? e.request_id
          : undefined;
      const retry = response.headers.get("Retry-After");
      throw new AdLibraryClientError(
        known ?? "upstream",
        response.status,
        known,
        rid,
        retry && /^\d+$/.test(retry)
          ? Math.min(Number(retry) * 1000, 86400000)
          : undefined,
        Array.isArray(e.candidates)
          ? (e.candidates.filter(record) as AdLibraryCandidate[]).slice(0, 5)
          : undefined,
        record(e.retry_with) && typeof e.retry_with.page_id === "string"
          ? { page_id: e.retry_with.page_id }
          : undefined,
        isReason(e.reason) ? e.reason : undefined,
        [
          "company_resolution",
          "initial_results",
          "pagination",
          "detail",
        ].includes(e.stage)
          ? e.stage
          : undefined,
        typeof e.resolved_page_id === "string" &&
          /^\d{1,32}$/.test(e.resolved_page_id)
          ? e.resolved_page_id
          : undefined,
        Number.isInteger(e.attempts) && e.attempts >= 0 && e.attempts <= 6
          ? e.attempts
          : undefined,
        validStatuses(e.upstream_status_counts, e.attempts)
          ? e.upstream_status_counts
          : undefined,
        e.retry_same_cursor === true && e.stage === "pagination",
        known === "invalid_request" ? readValidation(e.validation) : undefined,
      );
    }
    return data;
  } catch (e) {
    if (options.signal?.aborted) throw abort();
    if (timedOut) throw new AdLibraryClientError("timeout");
    if (e instanceof AdLibraryClientError) throw e;
    throw new AdLibraryClientError("transport");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", cancel);
  }
}
