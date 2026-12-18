import { permitted } from "../../../../pi-shared/src/research-policy.js";
import { researchDisabled } from "../../config.js";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { getAgentDir, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
  markAdLibraryBatchesDelivered,
  recoverAdLibraryBatches,
  type BatchClientOptions,
} from "./batch-client.js";
import { isBatchId } from "../../../../melon-data/src/ad-library/batch-receipt.js";
import { record } from "../../../../melon-data/src/ad-library/transport.js";

const recoveredMessage = "ad-library-receipts";

function projectJournal(cwd: string): string {
  const project = createHash("sha256").update(resolve(cwd)).digest("hex");
  return join(getAgentDir(), "discovery", "ad-library", project);
}

export function submissionOptions(ctx?: ExtensionContext, toolCallId?: string): BatchClientOptions {
  const journalDir = projectJournal(ctx?.cwd ?? process.cwd());
  if (!ctx || !toolCallId) return { journalDir };
  const entry = ctx.sessionManager.getBranch().find(entry =>
    entry.type === "message" && entry.message.role === "assistant" &&
    entry.message.content.some(part => part.type === "toolCall" && part.id === toolCallId),
  );
  return {
    journalDir,
    operationId: JSON.stringify([ctx.sessionManager.getSessionId(), toolCallId]),
    ...(entry?.type === "message" && { operationStartedAt: entry.message.timestamp }),
  };
}

function receiptsIn(message: unknown): string[] {
  if (!record(message) || !record(message.details)) return [];
  if (message.role === "toolResult" && message.toolName === "ad_library"
      && message.details.status === "accepted" && isBatchId(message.details.receipt)) {
    return [message.details.receipt];
  }
  if (message.customType === recoveredMessage && Array.isArray(message.details.receipts)) {
    return message.details.receipts.filter(isBatchId);
  }
  return [];
}

function deliveredReceipts(ctx: ExtensionContext): Set<string> {
  const receipts = new Set<string>();
  for (const entry of ctx.sessionManager.getEntries()) {
    const message = entry.type === "message" ? entry.message : entry;
    for (const id of receiptsIn(message)) receipts.add(id);
  }
  return receipts;
}

export function registerBatchRecovery(pi: ExtensionAPI): void {
  // Before the next prompt the prior run's messages have reached the session store.
  // This also runs in a fresh session in the same project after a process exit.
  pi.on("before_agent_start", async (_event, ctx) => {
    if (researchDisabled("ad_library") || !permitted("ad_library", ctx) || !pi.getActiveTools().includes("ad_library")) return;
    const options = { journalDir: projectJournal(ctx.cwd), signal: AbortSignal.timeout(3_000) };
    try {
      const recovered = await recoverAdLibraryBatches(options);
      if (!recovered.acknowledgements.length && !recovered.expired && !recovered.pending) return;
      const seen = deliveredReceipts(ctx);
      const incoming = recovered.acknowledgements.filter(ack => !seen.has(ack.batch_id));
      if (incoming.length < recovered.acknowledgements.length && ctx.sessionManager.getSessionFile()) {
        await markAdLibraryBatchesDelivered(seen, options);
      }
      const lines = incoming.map(ack => `Recovered Ad Library receipt ${ack.batch_id}. Read it before ${ack.expires_at}.`);
      if (recovered.pending) lines.push(`${recovered.pending} earlier Ad Library submission(s) could not yet be confirmed. Starting them again may repeat searches.`);
      if (recovered.expired) lines.push(`${recovered.expired} earlier Ad Library submission(s) expired before their receipts could be recovered.`);
      if (!lines.length) return;
      return { message: {
        customType: recoveredMessage, display: true, content: lines.join("\n"),
        details: { receipts: incoming.map(ack => ack.batch_id) },
      } };
    } catch {
      // A cancellation or a temporarily unreadable journal can be retried on the next prompt.
      return;
    }
  });

  pi.on("agent_end", async (event, ctx) => {
    if (researchDisabled("ad_library") || !permitted("ad_library", ctx) || !ctx.sessionManager.getSessionFile()) return;
    const delivered = new Set(event.messages.flatMap(receiptsIn));
    if (!delivered.size) return;
    const persisted = deliveredReceipts(ctx);
    const confirmed = new Set([...delivered].filter(id => persisted.has(id)));
    await markAdLibraryBatchesDelivered(confirmed, { journalDir: projectJournal(ctx.cwd) }).catch(() => undefined);
  });
}
