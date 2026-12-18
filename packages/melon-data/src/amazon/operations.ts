import { successResult } from "../result.js";
import type { AmazonClientOptions } from "./types.js";
import { AmazonClientError } from "./errors.js";
import { formatAmazonListing, formatAmazonProduct } from "./format.js";
import {
  AMAZON_NOT_FOUND_CODES,
  type AmazonNewReleasesParams,
  type AmazonProductParams,
  type AmazonResultEnvelope,
  type AmazonSearchParams,
} from "./types.js";
import { getAmazonProduct, newAmazonReleases, searchAmazon } from "./client.js";

function failureText(
  error: AmazonClientError,
  status: "not_found" | "error",
  kind: "listing" | "product",
): string {
  if (status === "not_found")
    return kind === "product"
      ? "No public Amazon product page was found for this ASIN: it may be delisted or region-blocked. This is not a retry signal."
      : "No public Amazon listing page was found for this selector. This is not a retry signal.";
  switch (error.code) {
    case "disabled":
      return "Amazon acquisition is disabled by the server gate (AMAZON_ENABLED). Ask the operator to enable it; this client does not retry.";
    case "invalid_request":
      return error.serverCode
        ? "The Amazon service rejected the request (amazon_invalid_request); check the selector, page and timeout bounds."
        : "The Amazon request was rejected before dispatch: invalid parameters or Discovery configuration.";
    case "queue_full":
      return "Amazon acquisition capacity is full; this client does not retry.";
    case "blocked":
      return `Amazon acquisition was blocked by the provider or proxy (${error.serverCode ?? "blocked"}). A later identical call may still succeed; this client never retries on its own.`;
    case "upstream":
      return error.reason
        ? `The Amazon upstream failed (${error.reason}); the page may have changed layout or returned an unusable body.`
        : "The Amazon upstream failed.";
    case "timeout":
      return "Amazon acquisition exceeded the server deadline.";
    case "transport":
      return "The Amazon endpoint could not be reached.";
    case "malformed":
      return "The Amazon endpoint returned a malformed success response.";
    default:
      return `Amazon request failed (${error.code}).`;
  }
}

export function amazonFailure(
  error: AmazonClientError,
  kind: "listing" | "product",
) {
  const status = AMAZON_NOT_FOUND_CODES.has(error.serverCode ?? "")
    ? "not_found"
    : "error";
  const usageText = error.usage
    ? [
        error.usage.wire_estimated
          ? `~${error.usage.wire_bytes} wire bytes (gzip estimate)`
          : `${error.usage.wire_bytes} wire bytes`,
        `${error.usage.decoded_bytes} decoded bytes`,
        `${error.usage.requests} request${error.usage.requests === 1 ? "" : "s"}`,
        error.usage.wire_incomplete ? "(incomplete)" : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const suffix = [
    error.serverCode ? `Server code: ${error.serverCode}.` : "",
    error.reason ? `Reason: ${error.reason}.` : "",
    error.retryAfterMs
      ? `Advisory retry after ${Math.ceil(error.retryAfterMs / 1000)} s; this client does not retry or wait.`
      : "",
    error.requestId ? `Request ID: ${error.requestId}.` : "",
    usageText ? `Usage for this call: ${usageText}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const text = failureText(error, status, kind);
  const details: AmazonResultEnvelope<never> = {
    status,
    error: {
      code: error.code,
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(error.serverCode === undefined
        ? {}
        : { serverCode: error.serverCode }),
      ...(error.requestId === undefined ? {} : { requestId: error.requestId }),
      ...(error.retryAfterMs === undefined
        ? {}
        : { retryAfterMs: error.retryAfterMs }),
      ...(error.reason === undefined ? {} : { reason: error.reason }),
      ...(error.usage === undefined ? {} : { usage: error.usage }),
    },
  };
  return {
    isError: status === "error",
    text: [text, suffix].filter(Boolean).join(" "),
    details,
  };
}

/** One New Releases page; sweep diffs stay with the caller. */
export async function executeAmazonNewReleases(
  params: AmazonNewReleasesParams,
  options: AmazonClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    return successResult(
      formatAmazonListing(await newAmazonReleases(params, options)),
    );
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof AmazonClientError)) throw error;
    return amazonFailure(error, "listing");
  }
}

/** One search page; sort is supplied to the formatter for honest copy. */
export async function executeAmazonSearch(
  params: AmazonSearchParams,
  options: AmazonClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    return successResult(
      formatAmazonListing(await searchAmazon(params, options), {
        sort: params.sort ?? "newest",
      }),
    );
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof AmazonClientError)) throw error;
    return amazonFailure(error, "listing");
  }
}

/** One product detail page; variations are never fetched here. */
export async function executeAmazonProduct(
  params: AmazonProductParams,
  options: AmazonClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    return successResult(
      formatAmazonProduct(await getAmazonProduct(params, options)),
    );
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof AmazonClientError)) throw error;
    return amazonFailure(error, "product");
  }
}
