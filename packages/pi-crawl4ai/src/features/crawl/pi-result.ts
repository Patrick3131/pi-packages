import { Type } from "typebox";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { executeCrawl } from "../../../../melon-data/src/crawl/crawlCore.js";
import { CrawlEvidenceSchema } from "../../../../melon-data/src/crawl/evidence.js";
import { capToolText } from "../../../../melon-data/src/crawl/presentation.js";

export const acquisitionSchema = Type.Object({
  evidence: CrawlEvidenceSchema,
  partial: Type.Boolean(),
  text: Type.String(),
  manifestPaths: Type.Array(Type.String()),
  nextCall: Type.Optional(Type.Object({ path: Type.String() })),
});

export function acquisitionResult(
  pi: ExtensionAPI,
  result: Awaited<ReturnType<typeof executeCrawl>>,
) {
  const { evidence, partial, manifestPath, manifestPaths } = result.details;
  const paths = manifestPaths ?? (manifestPath ? [manifestPath] : []);
  const path = paths[0];
  const search =
    path &&
    pi.getActiveTools?.().includes("tool_search") &&
    !pi.getActiveTools().includes("crawl_read") &&
    pi
      .getAllTools?.()
      .some((t) => t.name === "crawl_read" && t.exposure === "deferred");
  const hint = search
    ? 'Load crawl_read with tool_search(query="crawl_read", limit=1). '
    : "";
  const next = path
    ? hint + "Next: crawl_read(" + JSON.stringify({ path }) + ")\n"
    : "";
  const text = capToolText(next + result.content[0].text, path);
  return {
    ...result,
    content: [{ type: "text" as const, text }],
    structuredOutput: evidence,
    structuredContent: {
      evidence,
      text,
      partial: !!partial,
      manifestPaths: paths,
      ...(path && { nextCall: { path } }),
    },
  };
}
