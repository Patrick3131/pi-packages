import { formatAttempts } from "./transport.js";
import type {
  AgentToolResult,
  ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { isAdLibraryEnabledByEnv } from "../../config.js";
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
  isUnconfirmedGoogleReplay,
} from "./platforms/google/client.js";
import {
  adLibraryDefinition,
  inputCorrection,
  type AdLibraryToolParams,
} from "./unified.js";
import {
  adLibraryBatchDefinition,
  batchCorrection,
  type AdLibraryBatchToolParams,
} from "./batch/schema.js";
import {
  readAdLibraryBatch,
  recoverAdLibraryBatch,
  submitAdLibraryBatch,
  type AdLibraryBatchOptions,
} from "./batch/client.js";
import { formatAdLibraryBatch } from "./batch/format.js";

type Structured = NonNullable<AgentToolResult<unknown>["structuredContent"]>;

export async function executeAdLibrary(
  params: AdLibraryToolParams,
  signal?: AbortSignal,
): Promise<AgentToolResult<unknown>> {
  signal?.throwIfAborted();
  const { platform, ...selectors } = params;
  const correction = inputCorrection(params);
  if (correction) {
    const details = {
      platform,
      status: "error",
      error: { code: "invalid_request", message: correction },
    };
    return {
      isError: true,
      content: [{ type: "text", text: correction }],
      details,
      structuredContent: details,
    };
  }
  try {
    if (params.ad_id !== undefined) {
      const response = await getLinkedInAdDetail(
        {
          ad_id: params.ad_id,
          ...(params.timeout_ms === undefined
            ? {}
            : { timeout_ms: params.timeout_ms }),
        },
        { signal },
      );
      const details = { platform, status: "ok", response };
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
      return {
        content: [{ type: "text", text }],
        details,
        structuredContent: details as unknown as Structured,
      };
    }
    const defaultCap =
      platform === "meta" ? 10 : platform === "linkedin" ? 24 : 40;
    const body = {
      ...selectors,
      max_ads: params.max_ads ?? defaultCap,
    };
    const formatted =
      platform === "meta"
        ? formatAdLibrary(await searchAdLibrary(body, { signal }), false)
        : platform === "linkedin"
          ? formatLinkedInAds(
              await searchLinkedInAds(body, { signal }),
              false,
              body,
            )
          : formatGoogleAds(
              await searchGoogleAds(body, { signal }),
              false,
              body,
            );
    const response = formatted.details;
    const repeated = platform === "google" && isUnconfirmedGoogleReplay(response, params.cursor);
    const next =
      !response.complete &&
      !repeated &&
      response.next_cursor &&
      (platform === "google" || !params.domain)
        ? { platform, ...body, cursor: response.next_cursor }
        : undefined;
    const details = {
      platform,
      status: response.partial ? "partial" : "ok",
      response,
      ...(next ? { next_request: next } : {}),
    };
    let text = formatted.text;
    if (next) text += "\nNext request: " + JSON.stringify(next);
    else if (repeated)
      text += "\nThe same continuation is still unconfirmed. Stop this sweep.";
    else if (response.complete === false)
      text += platform === "meta" && params.domain
        ? "\nFor more ads, start a new search using the resolved page_id."
        : "\nIncomplete sample. No continuation token is available.";
    return {
      content: [{ type: "text", text }],
      details,
      structuredContent: details as unknown as Structured,
    };
  } catch (e) {
    if (!(e instanceof AdLibraryClientError)) throw e;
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
      if (e.requestId) text += ` Request: ${e.requestId}.`;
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
    return {
      isError: status === "error",
      content: [{ type: "text" as const, text }],
      details,
      structuredContent: details as unknown as Structured,
    };
  }
}

/**
 * Batch submission, explicit receipt reads and keyed recovery behind the same
 * ad-library gate. Items submit (journal first, idempotency key before the
 * send); batch_id and submission_key are read-only and can never start a scan.
 */
export async function executeAdLibraryBatch(
  params: AdLibraryBatchToolParams,
  signal?: AbortSignal,
  options: AdLibraryBatchOptions = {},
): Promise<AgentToolResult<unknown>> {
  signal?.throwIfAborted();
  const correction = batchCorrection(params);
  if (correction) {
    const details = {
      status: "error" as const,
      error: { code: "invalid_request", message: correction },
    };
    return {
      isError: true,
      content: [{ type: "text", text: correction }],
      details,
      structuredContent: details as unknown as Structured,
    };
  }
  const send: AdLibraryBatchOptions = { ...options, signal };
  try {
    let formatted;
    if ("items" in params) {
      const submitted = await submitAdLibraryBatch(params.items, send);
      formatted = formatAdLibraryBatch(submitted.receipt, submitted.submission_key);
    } else if ("batch_id" in params)
      formatted = formatAdLibraryBatch(await readAdLibraryBatch(params.batch_id, send));
    else
      formatted = formatAdLibraryBatch(
        await recoverAdLibraryBatch(params.submission_key, send),
      );
    return {
      isError: false,
      content: [{ type: "text" as const, text: formatted.text }],
      details: formatted.details,
      structuredContent: formatted.details as unknown as Structured,
    };
  } catch (e) {
    if (!(e instanceof AdLibraryClientError)) throw e;
    const status = e.serverCode === "ad_library_not_found" ? "not_found" : "error";
    const text =
      e.serverCode === "ad_library_conflict"
        ? "This idempotency key was already used with a different payload. Recovery cannot continue; start a new batch with different items."
        : e.serverCode === "ad_library_unavailable"
          ? "The batch is unavailable: the submission was never admitted or its retention window has ended. This client will not re-submit the same items with a new key."
          : e.serverCode === "ad_library_not_found"
            ? "Unknown or expired batch. Receipt reads never start a scan."
            : e.serverCode === "ad_library_disabled"
              ? "The Ad Library batch endpoint is disabled."
              : e.message +
                (e.serverCode ? ` Server code: ${e.serverCode}.` : "") +
                (e.reason ? ` Reason: ${e.reason}.` : "") +
                (e.retryAfterMs
                  ? ` Advisory retry after ${Math.ceil(e.retryAfterMs / 1000)} s; this client does not retry submits.`
                  : "");
    const error = Object.fromEntries(
      Object.entries({
        code: e.code,
        status: e.status,
        serverCode: e.serverCode,
        requestId: e.requestId,
        retryAfterMs: e.retryAfterMs,
        reason: e.reason,
      }).filter(([, value]) => value !== undefined),
    );
    const details = { status, error };
    return {
      isError: true,
      content: [{ type: "text" as const, text }],
      details,
      structuredContent: details as unknown as Structured,
    };
  }
}

export function registerAdLibrary(pi: ExtensionAPI): void {
  pi.registerTool({
    ...adLibraryDefinition,
    defaultActive: isAdLibraryEnabledByEnv(),
    execute: (_id, params, signal) => executeAdLibrary(params, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
  pi.registerTool({
    ...adLibraryBatchDefinition,
    defaultActive: isAdLibraryEnabledByEnv(),
    execute: (_id, params, signal) => executeAdLibraryBatch(params, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
}
