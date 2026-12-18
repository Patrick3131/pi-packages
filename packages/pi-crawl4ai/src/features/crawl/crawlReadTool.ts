import { crawlReadToolDefinition } from "../../../../melon-data/src/crawl/crawlReadToolDefinition.js";
import { defineTool, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Crawl4AIConfig } from "../../config";
import { getDefaultOutputDir } from "../../../../melon-data/src/crawl/saveOutput.js";
import { executeCrawlRead, DEFAULT_MAX_CHARS } from "../../../../melon-data/src/crawl/crawlReadCore.js";
export { executeCrawlRead, resolveReadablePath, buildManifestOverview } from "../../../../melon-data/src/crawl/crawlReadCore.js";
export type { CrawlReadParams, CrawlReadMode } from "../../../../melon-data/src/crawl/crawlReadCore.js";

export function registerCrawlReadTool(pi: ExtensionAPI, config: Crawl4AIConfig): void {
  pi.registerTool(defineTool({
    ...crawlReadToolDefinition,
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      if (signal?.aborted) throw new Error("Crawl read cancelled");
      const result = await executeCrawlRead(params, {
        outputRoot: config.raw.outputDir,
        cwd: ctx?.cwd ?? process.cwd(),
        pythonPath: config.raw.trafilatura?.pythonPath,
        signal,
        deadlineAt: Date.now() + config.timeout,
      });
      if (result.details.error) {
        // Throw so Pi records missing paths as tool errors rather than successful
        // results that merely contain an "Error:" string.
        throw new Error(result.text);
      }
      return {
        content: [{ type: "text", text: result.text }],
        details: result.details,
        structuredContent: { text: result.text, evidence: result.details.evidence },
        structuredOutput: result.details.evidence,
      };
    },
  }));
}
