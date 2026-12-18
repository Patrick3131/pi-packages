import { Type } from "typebox";
import type {
  AgentToolResult,
  ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import { isSearxngEnabledByEnv } from "../../config.js";
import { executeWebSearch } from "../../../../melon-data/src/web-search/client.js";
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
      const { text, ...result } = await executeWebSearch(params, { signal });
      return { ...result, content: [{ type: "text", text }] };
    },
  });
}
