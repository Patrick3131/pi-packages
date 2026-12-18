import { Type } from "typebox";
import type {
  AgentToolResult,
  ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import { isSearxngEnabledByEnv } from "../../config.js";
import { searchSearxng } from "../../../../melon-data/src/web-search/client.js";
import { searxngToolDefinition } from "../../../../melon-data/src/web-search/definitions.js";

export function registerSearxng(pi: ExtensionAPI): void {
  pi.registerTool({
    ...searxngToolDefinition,
    defaultActive: isSearxngEnabledByEnv(),
    outputSchema: Type.Union([
      Type.Object({
        query: Type.String(),
        count: Type.Integer(),
        page: Type.Integer(),
        results: Type.Array(
          Type.Object({ title: Type.String(), url: Type.String() }),
        ),
      }),
      Type.Object({ error: Type.Object({ code: Type.String() }) }),
    ]),
    async execute(_id, params, signal): Promise<AgentToolResult<unknown>> {
      try {
        const result = await searchSearxng(
          {
            query: params.query,
            maxResults: params.max_results,
            engines: params.engines,
            categories: params.categories,
            language: params.language,
            timeRange: params.time_range,
            page: params.page,
          },
          { signal },
        );
        const { query, count, page, results } = result.details;
        const text =
          result.text.length > 24000
            ? result.text.slice(0, 23960) + "\n[Preview shortened]"
            : result.text;
        return {
          content: [{ type: "text" as const, text }],
          details: result.details,
          structuredContent: { query, count, page, results },
        };
      } catch {
        signal?.throwIfAborted();
        const details = { error: { code: "search_failed" } };
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: "Search failed. Check the SearXNG endpoint and JSON support.",
            },
          ],
          details,
          structuredContent: details,
        };
      }
    },
  });
}
