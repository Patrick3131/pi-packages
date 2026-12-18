import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { BatchJournal, type JournalEntry } from "./batch-journal.js";
import { environment, resolveAdLibraryConfig } from "../../../../melon-data/src/config.js";
import { normalizeBatchItems } from "../../../../melon-data/src/ad-library/batch-input.js";
import {
  isBatchId,
  parseBatchAcknowledgement,
  parseBatchReceipt,
  type BatchAcknowledgement,
  type BatchReceipt,
} from "../../../../melon-data/src/ad-library/batch-receipt.js";
import { AdLibraryClientError, type AdLibraryOptions } from "../../../../melon-data/src/ad-library/transport.js";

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
      if (status === 401 && body?.error?.code === "ad_library_disabled")
        throw new AdLibraryClientError("batch_disabled", status);
      if (submitting && status === 404)
        throw new AdLibraryClientError("batch_not_supported", status);
      // A coordinator timeout can arrive after admission committed.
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

export interface BatchClientOptions extends AdLibraryOptions {
  journalDir?: string;
  operationId?: string;
  operationStartedAt?: number;
  now?: () => number;
}

function journal(options: BatchClientOptions) {
  if (!options.journalDir)
    throw new AdLibraryClientError("journal_unavailable");
  let origin: string;
  try {
    origin = resolveAdLibraryConfig(environment(options.env)).baseUrl;
  } catch {
    throw new AdLibraryClientError("invalid_request");
  }
  return new BatchJournal(options.journalDir, origin, options.now ?? Date.now);
}

function cancelled(signal?: AbortSignal) {
  if (signal?.aborted)
    throw new DOMException("Ad library batch cancelled.", "AbortError");
}

async function recoverEntry(
  entry: JournalEntry,
  store: BatchJournal,
  options: BatchClientOptions,
): Promise<BatchAcknowledgement> {
  cancelled(options.signal);
  if (entry.rejection)
    throw new AdLibraryClientError(
      entry.rejection.code,
      entry.rejection.status,
    );
  const now = options.now ?? Date.now;
  if (entry.expiresAt <= now())
    throw new AdLibraryClientError("batch_unavailable");
  if (entry.acknowledgement) return entry.acknowledgement;
  // An early 404 can race the original admission transaction. Bound this
  // invocation, retain the key, and let a later read recover the same receipt.
  const window = AbortSignal.timeout(
    Math.max(1, Math.min(2500, entry.expiresAt - now())),
  );
  const signal = options.signal
    ? AbortSignal.any([options.signal, window])
    : window;
  for (const waitMs of [0, 100, 300]) {
    let acknowledgement: BatchAcknowledgement;
    try {
      if (waitMs) await delay(waitMs, undefined, { signal });
      acknowledgement = await request(
        `${batches}/by-key`,
        { method: "GET", headers: { "Idempotency-Key": entry.key } },
        (wire) => parseBatchAcknowledgement(wire, entry.items.length),
        { ...options, signal },
      );
    } catch (error) {
      cancelled(options.signal);
      if (now() >= entry.expiresAt)
        throw new AdLibraryClientError("batch_unavailable");
      if (
        !window.aborted &&
        error instanceof AdLibraryClientError &&
        error.status === 404
      )
        continue;
      break;
    }
    await store.record(entry, "ack", acknowledgement);
    return acknowledgement;
  }
  throw new AdLibraryClientError("submission_unconfirmed");
}

export async function submitAdLibraryBatch(
  items: unknown,
  options: BatchClientOptions,
): Promise<BatchAcknowledgement> {
  const normalized = normalizeBatchItems(items);
  if (options.operationId !== undefined && !options.operationId)
    throw new AdLibraryClientError("invalid_request");
  cancelled(options.signal);
  const store = journal(options);
  const { entry, fresh } = await store.begin(
    options.operationId ?? randomUUID(),
    normalized,
    options.operationStartedAt,
  );
  if (!fresh) return recoverEntry(entry, store, options);
  await store.scan();
  if ((options.now ?? Date.now)() >= entry.expiresAt)
    throw new AdLibraryClientError("batch_unavailable");
  let acknowledgement: BatchAcknowledgement;
  try {
    acknowledgement = await request(
      batches,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": entry.key,
        },
        body: JSON.stringify({ items: normalized }),
      },
      (wire) => parseBatchAcknowledgement(wire, normalized.length),
      options,
    );
  } catch (error) {
    if (!(error instanceof AdLibraryClientError)) throw error;
    if (error.code === "submission_unconfirmed")
      return recoverEntry(entry, store, options);
    await store.record(entry, "rejection", {
      code: error.code,
      ...(error.status !== undefined && { status: error.status }),
    });
    throw error;
  }
  await store.record(entry, "ack", acknowledgement);
  return acknowledgement;
}

export async function recoverAdLibraryBatches(
  options: BatchClientOptions,
): Promise<{
  acknowledgements: BatchAcknowledgement[];
  pending: number;
  expired: number;
}> {
  const store = journal(options);
  const { entries, expired } = await store.scan();
  const available = entries.filter(
    (entry) => !entry.delivered && !entry.rejection,
  );
  const acknowledgements = available.flatMap((entry) =>
    entry.acknowledgement ? [entry.acknowledgement] : [],
  );
  const result = { acknowledgements, pending: 0, expired };
  const window = AbortSignal.timeout(3500);
  const signal = options.signal
    ? AbortSignal.any([options.signal, window])
    : window;
  for (const entry of available) {
    if (entry.acknowledgement) continue;
    if (signal.aborted) {
      result.pending++;
      continue;
    }
    try {
      result.acknowledgements.push(
        await recoverEntry(entry, store, { ...options, signal }),
      );
    } catch (error) {
      if (
        error instanceof AdLibraryClientError &&
        error.code === "batch_unavailable"
      )
        result.expired++;
      else result.pending++;
    }
  }
  return result;
}

export async function markAdLibraryBatchesDelivered(
  batchIds: ReadonlySet<string>,
  options: BatchClientOptions,
): Promise<void> {
  if (!batchIds.size) return;
  const store = journal(options);
  const { entries } = await store.scan();
  for (const entry of entries) {
    if (!entry.delivered && entry.acknowledgement && batchIds.has(entry.acknowledgement.batch_id))
      await store.record(entry, "delivered", true);
  }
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
