import type { AgentToolResult } from "@earendil-works/pi-coding-agent";

export function piResult(result: { text: string; details: object; isError: boolean }): AgentToolResult<unknown> {
  return {
    isError: result.isError,
    content: [{ type: "text", text: result.text }],
    details: result.details,
    structuredContent: result.details as NonNullable<AgentToolResult<unknown>["structuredContent"]>,
  };
}
