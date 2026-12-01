import { createHash, randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { environment, resolveAdLibraryJournalDir } from "../../../config.js";
import {
  AdLibraryClientError,
  getAdLibrary,
  postAdLibrary,
  record,
  type AdLibraryOptions,
} from "../transport.js";
import {
  AD_LIBRARY_BATCH_SCHEMA_VERSION,
  normalizeBatchItems,
  parseAdmissionReceipt,
  parseBatchReceipt,
  type AdLibraryBatchAdmission,
  type AdLibraryBatchReceipt,
  type NormalizedBatchItem,
} from "./schema.js";

/** Bounded recovery window for an early by-key miss: read-only retries, never a new admission. */
const DEFAULT_RECOVERY_ATTEMPTS = 3;
const DEFAULT_RECOVERY_DELAY_MS = 2000;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AdLibraryBatchOptions extends AdLibraryOptions {
  /** Journal directory; defaults to resolveAdLibraryJournalDir(env). */
  journalDir?: string;
  /** Read-only by-key attempts before surfacing the typed unavailable failure. */
  recoveryAttempts?: number;
  /** Delay between bounded by-key retries (tests inject 0). */
  recoveryDelayMs?: number;
}

type AnyReceipt = AdLibraryBatchAdmission | AdLibraryBatchReceipt;

// --- On-disk journal ----------------------------------------------------------

const JOURNAL_VERSION = "ad_library_batch_journal.v1";

export interface AdLibraryBatchJournalEntry {
  schema_version: typeof JOURNAL_VERSION;
  submission_key: string;
  created_at: string;
  request: { items: NormalizedBatchItem[] };
  batch_id: string | null;
  expiry: string | null;
}

/**
 * Deterministic journal slot per normalized request: the same items always map
 * to the same file, so the next invocation recovers the persisted key instead of
 * re-admitting.
 */
export function adLibraryBatchJournalFile(
  journalDir: string,
  items: NormalizedBatchItem[],
): string {
  const hash = createHash("sha256")
    .update(
      JSON.stringify({
        schema_version: AD_LIBRARY_BATCH_SCHEMA_VERSION,
        items,
      }),
    )
    .digest("hex");
  return join(journalDir, `${hash}.json`);
}

const isJournalEntry = (x: unknown): x is AdLibraryBatchJournalEntry =>
  record(x) &&
  x.schema_version === JOURNAL_VERSION &&
  typeof x.submission_key === "string" &&
  UUID.test(x.submission_key) &&
  record(x.request) &&
  Array.isArray(x.request.items) &&
  (x.batch_id === null || typeof x.batch_id === "string") &&
  (x.expiry === null || typeof x.expiry === "string");

function readJournal(path: string): AdLibraryBatchJournalEntry | null {
  try {
    const entry: unknown = JSON.parse(readFileSync(path, "utf8"));
    return isJournalEntry(entry) ? entry : null;
  } catch {
    return null;
  }
}

/** Published-last atomic write, mirroring the crawl4ai session-artifact pattern. */
function writeJournal(
  path: string,
  entry: AdLibraryBatchJournalEntry,
): void {
  mkdirSync(dirname(path), { recursive: true });
  const pending = `${path}.pending`;
  writeFileSync(pending, JSON.stringify(entry, null, 2));
  renameSync(pending, path);
}

/** A definitive non-admission frees the slot so a later submit may use a new key. */
function removeJournal(path: string): void {
  try {
    unlinkSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

function findJournalByKey(
  journalDir: string,
  submissionKey: string,
): AdLibraryBatchJournalEntry | null {
  try {
    for (const file of readdirSync(journalDir)) {
      if (!file.endsWith(".json")) continue;
      const entry = readJournal(join(journalDir, file));
      if (entry?.submission_key === submissionKey) return entry;
    }
  } catch {
    return null;
  }
  return null;
}

// --- Recovery -----------------------------------------------------------------

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted)
      return reject(new DOMException("Ad library cancelled.", "AbortError"));
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Ad library cancelled.", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });

const unavailable = () =>
  new AdLibraryClientError("ad_library_unavailable", 404, "ad_library_unavailable");

/**
 * Read-only keyed lookup. An early miss is not final while the original
 * submission may still be in flight: retry the GET a bounded number of times.
 * A miss past the recorded expiry (or exhausted retries) ends recovery as a
 * typed failure — never a new admission.
 */
export async function recoverAdLibraryBatch(
  submissionKey: string,
  options: AdLibraryBatchOptions = {},
): Promise<AdLibraryBatchReceipt> {
  if (typeof submissionKey !== "string" || !UUID.test(submissionKey))
    throw new AdLibraryClientError("invalid_request");
  const journalDir =
    options.journalDir ?? resolveAdLibraryJournalDir(environment(options.env));
  const expiry = findJournalByKey(journalDir, submissionKey)?.expiry ?? null;
  if (expiry && Date.now() >= Date.parse(expiry)) throw unavailable();
  const attempts = Math.max(1, options.recoveryAttempts ?? DEFAULT_RECOVERY_ATTEMPTS);
  const delayMs = options.recoveryDelayMs ?? DEFAULT_RECOVERY_DELAY_MS;
  for (let attempt = 1; ; attempt++) {
    try {
      return parseBatchReceipt(
        await getAdLibrary(
          `/v1/ad-library/batches/by-key/${submissionKey}`,
          options,
        ),
      );
    } catch (error) {
      if (
        !(error instanceof AdLibraryClientError) ||
        error.serverCode !== "ad_library_unavailable"
      )
        throw error;
      if (attempt >= attempts) throw error;
      await sleep(delayMs, options.signal);
    }
  }
}

// --- Submit and read ----------------------------------------------------------

/** Server answers that definitively did not admit free the journal slot. */
const NOT_ADMITTED = new Set([
  "invalid_request",
  "ad_library_disabled",
  "ad_library_queue_full",
]);

/**
 * Submit one batch. The idempotency key is generated before the first send and
 * journaled with the normalized request before dispatch; a crash after admission
 * recovers through the keyed lookup on the next invocation with the same items —
 * the same items are never re-POSTed with a fresh key.
 */
export async function submitAdLibraryBatch(
  items: unknown,
  options: AdLibraryBatchOptions = {},
): Promise<{ receipt: AnyReceipt; submission_key: string }> {
  const normalized = normalizeBatchItems(items);
  const journalDir =
    options.journalDir ?? resolveAdLibraryJournalDir(environment(options.env));
  const journalPath = adLibraryBatchJournalFile(journalDir, normalized);
  const existing = readJournal(journalPath);
  if (existing) {
    const receipt = await recoverAdLibraryBatch(existing.submission_key, {
      ...options,
    });
    if (receipt.batch_id && (!existing.batch_id || !existing.expiry))
      writeJournal(journalPath, {
        ...existing,
        batch_id: receipt.batch_id,
        expiry: receipt.expiry,
      });
    return { receipt, submission_key: existing.submission_key };
  }
  const submission_key = randomUUID();
  const entry: AdLibraryBatchJournalEntry = {
    schema_version: JOURNAL_VERSION,
    submission_key,
    created_at: new Date().toISOString(),
    request: { items: normalized },
    batch_id: null,
    expiry: null,
  };
  writeJournal(journalPath, entry);
  try {
    const receipt = parseAdmissionReceipt(
      await postAdLibrary(
        "/v1/ad-library/batches",
        { items: normalized },
        options,
        submission_key,
      ),
      normalized.length,
    );
    writeJournal(journalPath, {
      ...entry,
      batch_id: receipt.batch_id,
      expiry: receipt.expiry,
    });
    return { receipt, submission_key };
  } catch (error) {
    if (
      error instanceof AdLibraryClientError &&
      error.status !== undefined &&
      NOT_ADMITTED.has(error.serverCode ?? "")
    )
      removeJournal(journalPath);
    throw error;
  }
}

/** One receipt read by batch id: read-only, never starts a scan. */
export async function readAdLibraryBatch(
  batchId: string,
  options: AdLibraryBatchOptions = {},
): Promise<AdLibraryBatchReceipt> {
  if (typeof batchId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(batchId))
    throw new AdLibraryClientError("invalid_request");
  return parseBatchReceipt(
    await getAdLibrary(`/v1/ad-library/batches/${batchId}`, options),
  );
}

