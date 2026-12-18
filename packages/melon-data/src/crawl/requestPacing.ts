import type { Crawl4AIConfig } from "./config.js";
import { abortable } from "./http.js";

const bucketQueues = new Map<string, Promise<void>>();
const lastRequestAt = new Map<string, number>();

export function resetRequestPacingState(): void {
  bucketQueues.clear();
  lastRequestAt.clear();
}

export interface RequestPacingResult {
  bucket: string;
  minRequestIntervalMs: number;
  waitedMs: number;
}

function getRequestPacingPolicy(config: Crawl4AIConfig) {
  const minRequestIntervalMs = config.raw.minRequestIntervalMs;
  if (minRequestIntervalMs === undefined || minRequestIntervalMs <= 0) return undefined;

  return {
    bucket: "global",
    minRequestIntervalMs,
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) return Promise.reject(new Error("Crawl cancelled"));

  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = (callback: () => void) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      callback();
    };
    const abort = () => finish(() => reject(new Error("Crawl cancelled")));
    const done = () => finish(resolve);

    timer = setTimeout(done, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

export async function applyRequestPacing(
  config: Crawl4AIConfig,
  signal?: AbortSignal
): Promise<RequestPacingResult | undefined> {
  if (signal?.aborted) throw new Error("Crawl cancelled");
  const policy = getRequestPacingPolicy(config);
  if (!policy) return undefined;

  const prior = bucketQueues.get(policy.bucket) ?? Promise.resolve();
  let release!: () => void;
  const marker = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prior.then(() => marker, () => marker);
  bucketQueues.set(policy.bucket, tail);

  try {
    await (signal ? abortable(prior, signal) : prior);
    const previous = lastRequestAt.get(policy.bucket);
    const waitedMs =
      previous === undefined
        ? 0
        : Math.max(0, policy.minRequestIntervalMs - (Date.now() - previous));
    await sleep(waitedMs, signal);
    lastRequestAt.set(policy.bucket, Date.now());
    return { bucket: policy.bucket, minRequestIntervalMs: policy.minRequestIntervalMs, waitedMs };
  } catch (error) {
    if (signal?.aborted) throw new Error(signal.reason?.name === "AbortError" ? "Crawl cancelled" : String(signal.reason?.message ?? "Crawl cancelled"));
    throw error;
  } finally {
    release();
    void tail.then(() => {
      if (bucketQueues.get(policy.bucket) === tail) bucketQueues.delete(policy.bucket);
    });
  }
}
