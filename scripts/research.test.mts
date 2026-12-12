import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createToolSearchExtension,
  type ToolDefinition,
} from "@earendil-works/pi-coding-agent";
import discovery from "../packages/pi-discovery/src/index.ts";
import crawl from "../packages/pi-crawl4ai/src/index.ts";

// First query is canonical. Remaining queries have a top-three budget.
const intents = {
  crawl: ["scrape website", "fetch URL", "crawl website", "recursive crawl"],
  crawl_read: [
    "read saved crawl",
    "extract article text",
    "search manifest",
    "read saved page",
  ],
  crawl_interact: ["dynamic page interaction", "click scroll"],
  web_answer: ["web research", "find sources", "verify facts"],
  web_search_searxng: ["search engine results", "raw web search", "raw links"],
  youtube_search: ["find youtube videos", "videos by topic"],
  youtube_transcript: [
    "youtube subtitles",
    "youtube captions",
    "youtube transcript",
    "spoken text",
  ],
  youtube_channel: ["youtube subscribers", "recent uploads"],
  youtube_video: ["youtube video metadata", "release time", "youtube views"],
  reddit: ["reddit discussions", "subreddits", "reddit opinions"],
  ad_library: ["competitor ads", "Facebook ads", "LinkedIn ads"],
  social_profile: ["Instagram followers", "creator bio"],
  social_profile_posts: ["TikTok engagement", "creator post sample"],
  social_post: ["individual post", "carousel by URL"],
  amazon_search: ["Amazon newest products", "product keyword"],
  amazon_product: ["Amazon product price", "ASIN details"],
  amazon_new_releases: ["new releases rankings", "department rankings"],
};
test("native search finds all permitted research intents", async () => {
  process.env.HOME = process.cwd();
  for (const key of [
    "AMAZON",
    "SOCIAL",
    "YOUTUBE",
    "AD_LIBRARY",
    "WEB_ANSWER",
    "WEB_SEARCH",
  ])
    process.env["DISCOVERY_" + key + "_ENABLED"] = "1";
  process.env.CRAWL4AI_INTERACTION_ENABLED = "1";
  const catalog: ToolDefinition[] = [];
  let active: string[] = [];
  const pi = {
    registerTool(tool: ToolDefinition) {
      catalog.push(tool);
    },
    registerCommand() {},
    on() {},
    getActiveTools: () => active,
    setActiveTools: (names: string[]) => (active = names),
    getAllTools: () => catalog,
  };
  discovery(pi as never);
  crawl(pi as never);
  assert.deepEqual(
    catalog.map((t) => t.name).sort(),
    Object.keys(intents).sort(),
  );
  for (const tool of catalog) {
    assert.equal(tool.exposure, "deferred", tool.name);
    assert.ok(
      tool.outputSchema && tool.namespace && tool.annotations,
      tool.name,
    );
  }
  let search;
  createToolSearchExtension()({
    ...pi,
    registerTool: (tool) => (search = tool),
  } as never);
  const rank = async (query: string, limit?: number) => {
    active = [];
    await search.execute("rank", { query, limit });
    return active;
  };
  const failed = [];
  for (const [name, queries] of Object.entries(intents)) {
    for (const [index, query] of [name, ...queries].entries()) {
      const loaded = await rank(query, index < 2 ? 1 : 3);
      if (!loaded.includes(name)) failed.push({ query, name, loaded });
    }
  }
  console.log("Default spillover", await rank("crawl_read"), "misses", failed);
  assert.deepEqual(failed, []);
});
