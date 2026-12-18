import { acquisitionSchema, acquisitionResult } from "./pi-result";
import { defineTool, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Crawl4AIConfig } from "../../config";
import { crawlInteractToolDefinition } from "../../../../melon-data/src/crawl/crawlInteractToolDefinition.js";
import { executeCrawlInteract } from "../../../../melon-data/src/crawl/crawlCapabilities.js";

export function registerCrawlInteractTool(pi: ExtensionAPI, config: Crawl4AIConfig): void {
  pi.registerTool(defineTool({
    ...crawlInteractToolDefinition,
    outputSchema: acquisitionSchema,
    async execute(_id, params, signal, _onUpdate, ctx) {
      const result = await executeCrawlInteract(params, config, { signal, cwd: ctx?.cwd ?? process.cwd() });
      return acquisitionResult(pi, result);
    },
  }));
}
