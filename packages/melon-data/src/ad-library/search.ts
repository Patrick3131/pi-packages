import { formatAttempts } from "./transport.js";
import {
  searchAdLibrary,
  formatAdLibrary,
  AdLibraryClientError,
} from "./platforms/meta/client.js";
import {
  getLinkedInAdDetail,
  searchLinkedInAds,
  formatLinkedInAds,
} from "./platforms/linkedin/client.js";
import {
  searchGoogleAds,
  formatGoogleAds,
} from "./platforms/google/client.js";
import { inputCorrection, type AdLibrarySearchParams } from "./unified.js";
import type { AdLibraryOptions } from "./transport.js";

export interface AdSearchResult {
  platform: AdLibrarySearchParams["platform"];
  status: "ok" | "partial";
  request?: AdLibrarySearchParams;
  response: Awaited<
    ReturnType<
      | typeof searchAdLibrary
      | typeof searchLinkedInAds
      | typeof searchGoogleAds
      | typeof getLinkedInAdDetail
    >
  >;
  next_request?: AdLibrarySearchParams;
  resolved_page_request?: AdLibrarySearchParams;
}

/** One public search. Batch receipts and host sessions belong to the caller. */
export async function searchAds(
  params: AdLibrarySearchParams,
  options: AdLibraryOptions = {},
): Promise<AdSearchResult> {
  options.signal?.throwIfAborted();
  const correction = inputCorrection(params);
  if (correction || !["meta", "linkedin", "google"].includes(params.platform)) {
    const error = new AdLibraryClientError("invalid_request");
    if (correction) error.message += " " + correction;
    throw error;
  }
  const { platform, ...selectors } = params;
  if (params.ad_id !== undefined) {
    const response = await getLinkedInAdDetail(
      { ad_id: params.ad_id, timeout_ms: params.timeout_ms },
      options,
    );
    return { platform, status: "ok", response };
  }
  const body = {
    ...selectors,
    max_ads:
      params.max_ads ??
      (platform === "meta" ? 10 : platform === "linkedin" ? 24 : 40),
  };
  const response =
    platform === "meta"
      ? await searchAdLibrary(body, options)
      : platform === "linkedin"
        ? await searchLinkedInAds(body, options)
        : await searchGoogleAds(body, options);
  const request = { platform, ...body };
  const next =
    !response.complete &&
    response.next_cursor &&
    response.next_cursor !== params.cursor &&
    !(platform === "meta" && params.domain)
      ? { ...request, cursor: response.next_cursor }
      : undefined;
  let restart: AdLibrarySearchParams | undefined;
  if (
    !response.complete &&
    response.provider === "meta_ad_library" &&
    params.domain &&
    response.resolved_page?.page_id
  ) {
    restart = { ...request, page_id: response.resolved_page.page_id };
    delete restart.domain;
    delete restart.cursor;
  }
  return {
    platform,
    request,
    response:
      response.provider === "meta_ad_library"
        ? Object.assign(response, { requestId: response.id })
        : response,
    status: response.partial ? "partial" : "ok",
    ...(next && { next_request: next }),
    ...(restart && { resolved_page_request: restart }),
  };
}

/** Only a cursor advances the current search. A resolved page starts a new one. */
export function adSearchProgress(result: AdSearchResult) {
  const { response, request, next_request, resolved_page_request } = result;
  const next = next_request?.cursor;
  if ("ad" in response) return { next, note: undefined };
  const notes: string[] = [];
  if (response.partial || response.complete === false) notes.push("Partial coverage.");
  if (resolved_page_request) {
    notes.push("Start a new search using the resolved page_id: " + JSON.stringify(resolved_page_request));
  } else if (!next && !response.complete && request?.cursor && response.next_cursor === request.cursor) {
    notes.push("The same continuation is still unconfirmed. Stop this sweep.");
  } else if (!next && response.complete === false) {
    notes.push("Incomplete sample. No continuation token is available.");
  }
  return { next, note: notes.join(" ") || undefined };
}

export function formatAdSearch(result: AdSearchResult): string {
  const { response, request, next_request: next } = result;
  if ("ad" in response) {
    const { ad } = response;
    const text = [
      `LinkedIn ad ${ad.ad_id}`,
      ad.advertiser.name && `Advertiser: ${ad.advertiser.name}`,
      ad.author?.name && `Author: ${ad.author.name}`,
      ad.transparency?.payer && `Payer: ${ad.transparency.payer}`,
      ad.headline,
      ad.commentary,
      ad.cta,
      ...(ad.transparency?.targeting?.disclosures ?? []).map(
        (d) => d.label + ": " + d.text,
      ),
      ad.detail_url,
      `Request: ${response.id}`,
    ]
      .filter(Boolean)
      .join("\n");
    return text;
  }
  const formatted =
    response.provider === "meta_ad_library"
      ? formatAdLibrary(response, false, response.mode !== "keyword")
      : response.provider === "linkedin_ad_library"
        ? formatLinkedInAds(response, false, request)
        : formatGoogleAds(response, false, request);
  const { note } = adSearchProgress(result);
  let text = formatted.text;
  if (note) text += "\n" + note;
  if (next) text += "\nNext request: " + JSON.stringify(next);
  return text;
}

export function adSearchFailure(
  params: AdLibrarySearchParams,
  e: AdLibraryClientError,
) {
  const { platform } = params;
  const status =
    e.serverCode === "ad_library_page_not_found" ||
    e.serverCode === "ad_library_ad_not_found"
      ? "not_found"
      : e.serverCode === "ad_library_page_ambiguous"
        ? "ambiguous"
        : "error";
  const candidateText = e.candidates?.length
    ? `\nCandidates: ${e.candidates.map((c) => `${c.page_name ?? "unknown"} page_id=${c.page_id} votes=${c.votes}/${c.ads} ads`).join("; ")}` +
      (e.retryWith ? `\nRetry with page_id=${e.retryWith.page_id}.` : "")
    : "";
  let text =
    (status === "not_found"
      ? "No matching advertiser resolved in the sampled results. Use a page_id from keyword results."
      : status === "ambiguous"
        ? "Advertiser resolution is ambiguous. Use a page_id from keyword results; the brand may still have ads."
        : e.reason === "cursor_mismatch"
          ? "Cursor does not match this selector/filters. Restart without cursor."
          : e.message +
            (e.reason ? ` Reason: ${e.reason}.` : "") +
            (e.retryAfterMs
              ? ` Retry after ${e.retryAfterMs / 1000} s.`
              : "")) + candidateText;
  if (platform === "linkedin") {
    if (e.serverCode === "ad_library_ad_not_found")
      text = "LinkedIn returned ad not found.";
    else if (status === "not_found")
      text =
        "Company page could not be resolved. Verify its slug or use account_owner for name discovery.";
    if (e.serverCode === "ad_library_blocked")
      text +=
        e.upstreamStatusCounts?.["403"] === e.attempts && e.attempts
          ? " LinkedIn denied access. Ad activity is unknown."
          : " Ad activity is unknown.";
    text += formatAttempts(e.attempts, e.upstreamStatusCounts);
    if (e.resolvedPageId) text += ` Advertiser page ID: ${e.resolvedPageId}.`;
    if (e.stage) text += ` Stage: ${e.stage}.`;
    if (e.requestId && !text.includes(e.requestId))
      text += ` Request: ${e.requestId}.`;
  }
  const error = Object.fromEntries(
    Object.entries({
      code: e.code,
      status: e.status,
      serverCode: e.serverCode,
      requestId: e.requestId,
      retryAfterMs: e.retryAfterMs,
      candidates: e.candidates,
      retry_with: e.retryWith,
      reason: e.reason,
      validation: e.validation,
      attempts: e.attempts,
      upstream_status_counts: e.upstreamStatusCounts,
      stage: e.stage,
      resolved_page_id: e.resolvedPageId,
    }).filter(([, value]) => value !== undefined),
  );
  const retry = platform === "linkedin" && params.cursor && e.retrySameCursor;
  const details = {
    platform,
    status,
    error,
    ...(retry ? { next_request: { ...params } } : {}),
  };
  if (retry)
    text +=
      "\nNo page was returned. You can retry this request with the same cursor.";
  return { text, details, isError: status === "error" };
}
