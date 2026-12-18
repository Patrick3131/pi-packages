import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { readAdLibraryBatch, submitAdLibraryBatch, type BatchClientOptions } from "./batch-client.js";
import { formatBatchReceipt } from "../../../../melon-data/src/ad-library/batch-receipt.js";
import type { AdLibraryToolParams } from "../../../../melon-data/src/ad-library/definitions.js";
import { AdLibraryClientError } from "../../../../melon-data/src/ad-library/transport.js";

function result(
  details: NonNullable<AgentToolResult<unknown>["structuredContent"]>,
  text: string,
  isError = false,
): AgentToolResult<unknown> {
  return { ...(isError && { isError }), content: [{ type: "text", text }], details, structuredContent: details };
}

export async function executeBatchTool(
  params: AdLibraryToolParams,
  options: BatchClientOptions,
): Promise<AgentToolResult<unknown>> {
  try {
    if (Object.keys(params).length !== 1) throw new AdLibraryClientError("invalid_request");
    if (params.items !== undefined) {
      const { batch_id: receipt, expires_at } = await submitAdLibraryBatch(params.items, options);
      return result({ status: "accepted", receipt, expires_at }, `Accepted. Read receipt ${receipt} before ${expires_at}.`);
    }
    if (params.receipt === undefined) throw new AdLibraryClientError("invalid_request");
    const snapshot = await readAdLibraryBatch(params.receipt, options);
    const { batch_id: receipt, expires_at, rows, counts } = snapshot;
    return result({
      status: counts.finished === rows.length ? "complete" : "in_progress", receipt, expires_at, rows, counts,
    }, formatBatchReceipt(snapshot));
  } catch (error) {
    if (!(error instanceof AdLibraryClientError)) throw error;
    const message = error.code === "batch_not_supported" ? "This Discovery service does not provide batch submission."
      : error.code === "batch_disabled" ? "Discovery has disabled new Ad Library batches."
      : error.code === "batch_unavailable" ? "The receipt is unknown or has expired."
      : error.code === "submission_unconfirmed" ? "Submission unconfirmed. Pi will check again on the next turn. Starting a new batch could repeat the searches."
      : error.code === "invalid_request" ? "Pass a platform and its selectors, 1–24 first-page lookups in items, or a receipt alone."
      : `Ad Library batch request failed (${error.code}).`;
    return result({ status: "error", error: { code: error.code } }, message, true);
  }
}
