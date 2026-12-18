import type {
  AgentToolResult,
  ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import { redditDefinition, researchReddit } from "../../../../melon-data/src/reddit/client.js";
export { redditParameters } from "../../../../melon-data/src/reddit/client.js";

export function registerReddit(pi: ExtensionAPI): void {
  pi.registerTool({
    ...redditDefinition,
    async execute(_id, params, signal): Promise<AgentToolResult<unknown>> {
      const result = await researchReddit(params, signal);
      return {
        ...result,
        structuredContent: result.structuredContent as NonNullable<
          AgentToolResult<unknown>["structuredContent"]
        >,
      };
    },
  });
}
