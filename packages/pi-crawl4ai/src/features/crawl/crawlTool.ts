import { acquisitionSchema, acquisitionResult } from "./pi-result";
import { crawlToolDefinition } from "../../../../melon-data/src/crawl/crawlToolDefinition.js";
import { defineTool, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Crawl4AIConfig } from "../../config";
import { executeCrawl } from "../../../../melon-data/src/crawl/crawlCore.js";
export { buildDeepCrawlStrategy } from "../../../../melon-data/src/crawl/crawlCore.js";

export function registerCrawlTool(pi: ExtensionAPI, config: Crawl4AIConfig): void {
  pi.registerTool(defineTool({
    ...crawlToolDefinition,
    outputSchema: acquisitionSchema,
    async execute(_id, params, signal, onUpdate, ctx) {
      const result = await executeCrawl(params, config, { signal, onUpdate, cwd: ctx?.cwd ?? process.cwd() });
      return acquisitionResult(pi, result);
    },
  }));
}
