import type {
  AdLibraryBatchAdmission,
  AdLibraryBatchReceipt,
  AdLibraryBatchRow,
} from "./schema.js";

/** Model-visible text stays bounded; structured output keeps the full contract. */
const TEXT_CAP = 12000;
const LABEL_RESERVE = 220;
const CANDIDATE_NAMES = 3;

const clip = (value: string, cap: number) =>
  value.length > cap ? `${value.slice(0, cap)}…` : value;

type AnyReceipt = AdLibraryBatchAdmission | AdLibraryBatchReceipt;

const totalItems = (receipt: AnyReceipt) =>
  "counts" in receipt ? receipt.counts.items : receipt.items;
const finishedItems = (receipt: AnyReceipt) =>
  "counts" in receipt ? receipt.counts.finished : 0;
const failedItems = (receipt: AnyReceipt) =>
  "counts" in receipt ? receipt.counts.failed : 0;
const receiptRows = (receipt: AnyReceipt): AdLibraryBatchRow[] =>
  "counts" in receipt ? receipt.rows : [];

/**
 * One line per row: position, platform, selector, status. Finished rows add
 * returned-of-declared totals, completion, verified-empty (or its inconclusive
 * evidence), unresolved identity with at most three candidate names, and the
 * follow-up page_id suggestion when the server supplies one.
 */
function rowLine(row: AdLibraryBatchRow): string {
  const head = `${row.position} · ${row.platform} · ${clip(row.selector.type, 40)}=${clip(row.selector.value, 120)} · ${row.status}`;
  if (row.status !== "finished") return head;
  const parts: string[] = [];
  if (row.outcome?.kind === "disabled") parts.push("ad library disabled for this item");
  else if (row.outcome?.kind === "error")
    parts.push(
      `failed (${row.outcome.code}${row.outcome.reason ? `: ${clip(row.outcome.reason, 80)}` : ""})`,
    );
  else if (row.outcome?.kind === "result") {
    if (row.coverage) {
      parts.push(
        row.coverage.provider_total == null
          ? `${row.coverage.returned} returned · declared total unknown`
          : `${row.coverage.returned} returned of ${row.coverage.provider_total} declared`,
      );
      parts.push(row.coverage.complete ? "complete" : "incomplete");
      if (row.coverage.has_next_cursor) parts.push("continuation available");
      if (row.coverage.dropped > 0) parts.push(`${row.coverage.dropped} dropped`);
    }
    if (row.verified_empty)
      parts.push(
        row.verified_empty.verified
          ? `verified empty${row.verified_empty.evidence ? ` (${clip(row.verified_empty.evidence, 80)})` : ""}`
          : `zero ads inconclusive${row.verified_empty.evidence ? ` (${clip(row.verified_empty.evidence, 80)})` : ""}`,
      );
    if (row.identity) {
      if (row.identity.status === "resolved")
        parts.push(`page_id=${row.identity.page_id ?? "unknown"}`);
      else {
        const names = (row.identity.candidates ?? [])
          .slice(0, CANDIDATE_NAMES)
          .map((c) => c.page_name ?? `page_id=${c.page_id}`);
        parts.push(
          `identity ${row.identity.status}${names.length ? ` · candidates: ${names.join(", ")}` : ""}`,
        );
      }
      if (row.identity.follow_up)
        parts.push(`follow up with page_id=${row.identity.follow_up.page_id}`);
    }
    if (row.findings)
      parts.push(
        `${row.findings.inspected} inspected · ${row.findings.previewed} previewed`,
      );
  }
  return parts.length ? `${head} · ${parts.join(" · ")}` : head;
}

export interface FormattedAdLibraryBatch {
  text: string;
  summary: string;
  details: {
    status: "pending" | "finished";
    submission_key?: string;
    response: AnyReceipt;
  };
}

export function formatAdLibraryBatch(
  receipt: AnyReceipt,
  submissionKey?: string,
): FormattedAdLibraryBatch {
  const total = totalItems(receipt);
  const finished = finishedItems(receipt);
  const summary =
    `Ad Library batch ${receipt.batch_id} · ${finished}/${total} finished · ${failedItems(receipt)} failed · ${receipt.status}`;
  const rows = receiptRows(receipt);
  let text =
    summary +
    `\nDeadline ${receipt.deadline} · retention until ${receipt.expiry}.`;
  let shown = 0;
  for (const line of rows.map(rowLine)) {
    if (text.length + line.length + 1 > TEXT_CAP - LABEL_RESERVE) break;
    text += `\n${line}`;
    shown++;
  }
  const labels: string[] = [];
  if (shown < rows.length)
    labels.push(
      `Text view shortened: ${shown}/${rows.length} rows shown; structured output keeps every row.`,
    );
  labels.push("Each row is a first-page sample, not total active inventory.");
  if (receipt.status === "pending") {
    const hint = `Batch ${receipt.batch_id} · ${total - finished} pending — re-call with batch_id`;
    if (text.length + hint.length + 1 <= TEXT_CAP) text += `\n${hint}`;
  }
  for (const label of labels)
    if (label && text.length + label.length + 1 <= TEXT_CAP) text += `\n${label}`;
  return {
    text,
    summary,
    details: {
      status: receipt.status,
      ...(submissionKey ? { submission_key: submissionKey } : {}),
      response: receipt,
    },
  };
}
