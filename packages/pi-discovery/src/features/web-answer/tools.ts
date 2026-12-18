import { Type } from "typebox";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { isWebAnswerEnabledByEnv } from "../../config.js";
import {
  executeWebAnswer,
  webAnswerFailure,
  webActivitySummary,
  WebAnswerClientError,
} from "../../../../melon-data/src/web-answer/client.js";
import { webAnswerToolDefinition } from "../../../../melon-data/src/web-answer/definitions.js";

export function registerWebAnswer(pi: ExtensionAPI): void {
  pi.registerTool({
    ...webAnswerToolDefinition,
    defaultActive: isWebAnswerEnabledByEnv(),
    outputSchema: Type.Union([
      Type.Object({
        text: Type.String(),
        query: Type.String(),
        gaps: Type.Array(Type.String()),
        sources: Type.Array(
          Type.Object({
            url: Type.String(),
            title: Type.Optional(Type.String()),
          }),
        ),
        searches: Type.Array(Type.Object({ action: Type.String() })),
      }),
      Type.Object({ error: Type.Object({ code: Type.String() }) }),
    ]),
    executionMode: "sequential",
    async execute(
      _id,
      params,
      signal,
    ): Promise<
      import("@earendil-works/pi-coding-agent").AgentToolResult<unknown>
    > {
      try {
        const { text, truncated, details } = await executeWebAnswer(params, { signal });
        return {
          content: [{ type: "text", text }],
          details,
          structuredContent: { ...details, text, truncated },
        };
      } catch (error) {
        signal?.throwIfAborted();
        if (!(error instanceof WebAnswerClientError)) throw error;
        const { details, text } = webAnswerFailure(error);
        return {
          isError: true,
          structuredContent: details,
          content: [{ type: "text", text }],
          details,
        };
      }
    },
    renderCall(args, theme) {
      return new Text(
        theme.fg("toolTitle", theme.bold("web_answer ")) +
          String(args.query ?? "…"),
        0,
        0,
      );
    },
    renderResult(result, { expanded }, theme) {
      if (result.isError)
        return new Text(
          theme.fg(
            "error",
            result.content
              .filter((c) => c.type === "text")
              .map((c) => c.text)
              .join("\n"),
          ),
          0,
          0,
        );
      const d = result.details as {
        sources?: Array<{ url: string; title?: string }>;
        gaps?: string[];
        model?: string;
        searches: import("../../../../melon-data/src/web-answer/types.js").WebAnswerResult["searches"];
        timings: import("../../../../melon-data/src/web-answer/types.js").WebAnswerResult["timings"];
      };
      const lines = [
        `Web answer · ${d.model ?? "unknown model"} · ${d.sources?.length ?? 0} search results`,
      ];
      lines.push(webActivitySummary(d));
      if (expanded)
        for (const source of d.sources ?? [])
          lines.push(`${source.title ?? source.url} — ${source.url}`);
      if (d.gaps?.length) lines.push("Gaps: " + d.gaps.join(", "));
      return new Text(lines.join("\n"), 0, 0);
    },
  });
}
