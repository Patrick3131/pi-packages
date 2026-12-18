import type {
  AgentToolResult,
  ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { isAdLibraryEnabledByEnv } from "../../config.js";
import { AdLibraryClientError } from "../../../../melon-data/src/ad-library/transport.js";
import { searchAds, formatAdSearch, adSearchFailure } from "../../../../melon-data/src/ad-library/search.js";
import type { AdLibrarySearchParams } from "../../../../melon-data/src/ad-library/unified.js";
import {
  adLibraryDefinition,
  type AdLibraryToolParams,
} from "../../../../melon-data/src/ad-library/definitions.js";
import { executeBatchTool } from "./batch-tool.js";
import { registerBatchRecovery, submissionOptions } from "./batch-session.js";
import type { BatchClientOptions } from "./batch-client.js";

type Structured = NonNullable<AgentToolResult<unknown>["structuredContent"]>;

async function executeAdLibrarySearch(
  params: AdLibrarySearchParams,
  signal?: AbortSignal,
): Promise<AgentToolResult<unknown>> {
  try {
    const details = await searchAds(params, { signal });
    return {
      content: [{ type: "text", text: formatAdSearch(details) }],
      details,
      structuredContent: details as unknown as Structured,
    };
  } catch (e) {
    if (!(e instanceof AdLibraryClientError)) throw e;
    const { text, details, isError } = adSearchFailure(params, e);
    return {
      isError,
      content: [{ type: "text", text }],
      details,
      structuredContent: details as unknown as Structured,
    };
  }
}
export async function executeAdLibrary(
  params: AdLibraryToolParams,
  signal?: AbortSignal,
  options?: BatchClientOptions,
): Promise<AgentToolResult<unknown>> {
  signal?.throwIfAborted();
  if (
    params.platform !== undefined &&
    !("items" in params || "receipt" in params)
  ) {
    return executeAdLibrarySearch(
      { ...params, platform: params.platform },
      signal,
    );
  }
  return executeBatchTool(params, {
    ...(options ?? ("items" in params ? submissionOptions() : {})),
    signal: signal ?? options?.signal,
  });
}

export function registerAdLibrary(pi: ExtensionAPI): void {
  registerBatchRecovery(pi);
  pi.registerTool({
    ...adLibraryDefinition,
    promptGuidelines: [
      "After submitting items, read the returned receipt. If submission is unconfirmed, Pi checks the original submission again on the next turn. Starting a new batch can repeat searches.",
      ...adLibraryDefinition.promptGuidelines,
    ],
    defaultActive: isAdLibraryEnabledByEnv(),
    execute: (id, params, signal, _update, ctx) =>
      executeAdLibrary(
        params,
        signal,
        params.items === undefined ? undefined : submissionOptions(ctx, id),
      ),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
}
