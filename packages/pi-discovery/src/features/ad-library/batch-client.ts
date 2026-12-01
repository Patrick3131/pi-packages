import { randomUUID } from "node:crypto";
import { environment, resolveAdLibraryConfig } from "../../config.js";
import { normalizeBatchItems } from "./batch-input.js";
import {
  isBatchId,
  parseBatchAcknowledgement,
  parseBatchReceipt,
  type BatchAcknowledgement,
  type BatchReceipt,
} from "./batch-receipt.js";
import { AdLibraryClientError, type AdLibraryOptions } from "./transport.js";

const batches = "/v1/ad-library/batches";
const statusCodes: Record<number, string> = {
  400: "invalid_request",
  401: "unauthorized",
  403: "forbidden",
  404: "batch_unavailable",
  409: "batch_conflict",
  413: "invalid_request",
  422: "invalid_request",
  429: "queue_full",
  503: "unavailable",
};

async function request<T>(
  path: string,
  init: RequestInit,
  parse: (data: unknown) => T,
  options: AdLibraryOptions,
): Promise<T> {
  const cancelled = () =>
    new DOMException("Ad library batch cancelled.", "AbortError");
  if (options.signal?.aborted) throw cancelled();
  let config: ReturnType<typeof resolveAdLibraryConfig>;
  try {
    config = resolveAdLibraryConfig(environment(options.env));
  } catch {
    throw new AdLibraryClientError("invalid_request");
  }
  const deadline = AbortSignal.timeout(config.timeoutMs);
  const signal = options.signal
    ? AbortSignal.any([options.signal, deadline])
    : deadline;
  const submitting = init.method === "POST";
  try {
    const response = await (options.fetch ?? fetch)(config.baseUrl + path, {
      ...init,
      signal,
      redirect: "error",
      cache: "no-store",
      headers: { Accept: "application/json", ...init.headers },
    });
    const body = await response.json().catch(() => undefined);
    if (!response.ok) {
      const { status } = response;
      if (submitting && status === 404)
        throw new AdLibraryClientError("batch_not_supported", status);
      if (
        submitting &&
        status === 503 &&
        body?.error?.code === "coordinator_unavailable"
      )
        throw new AdLibraryClientError("unavailable", status);
      if (submitting && (status === 408 || status >= 500))
        throw new AdLibraryClientError("submission_unconfirmed", status);
      throw new AdLibraryClientError(statusCodes[status] ?? "upstream", status);
    }
    if (response.status !== (submitting ? 202 : 200))
      throw new AdLibraryClientError("malformed");
    return parse(body);
  } catch (error) {
    if (options.signal?.aborted) throw cancelled();
    if (
      submitting &&
      (!(error instanceof AdLibraryClientError) || error.code === "malformed")
    )
      throw new AdLibraryClientError("submission_unconfirmed");
    if (deadline.aborted)
      throw new AdLibraryClientError(
        submitting ? "submission_unconfirmed" : "timeout",
      );
    if (error instanceof AdLibraryClientError) throw error;
    throw new AdLibraryClientError("transport");
  }
}

export async function submitAdLibraryBatch(
  items: unknown,
  options: AdLibraryOptions = {},
): Promise<BatchAcknowledgement> {
  return request(
    batches,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
      },
      body: JSON.stringify({ items: normalizeBatchItems(items) }),
    },
    parseBatchAcknowledgement,
    options,
  );
}

export async function readAdLibraryBatch(
  batchId: string,
  options: AdLibraryOptions = {},
): Promise<BatchReceipt> {
  if (!isBatchId(batchId)) throw new AdLibraryClientError("invalid_request");
  return request(
    `${batches}/receipt`,
    { method: "GET", headers: { "Batch-Receipt": batchId } },
    (body) => parseBatchReceipt(body, batchId),
    options,
  );
}
