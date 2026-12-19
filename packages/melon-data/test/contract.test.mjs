import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import * as sdk from "../src/index.ts";

test("the public SDK has no host or sibling source dependencies", () => {
  const root = new URL("../src/", import.meta.url);
  for (const file of readdirSync(root, { recursive: true })) {
    if (!file.endsWith(".ts")) continue;
    const source = readFileSync(new URL(file, root), "utf8");
    assert.doesNotMatch(source, /(?:from\s+|import\s*\()["'](?:@earendil-works\/|eve(?:\/|["'])|@melon\/|[^"']*\/pi-)/, file);
  }
});

async function researchContract(client) {
  const env = { DISCOVERY_BASE_URL: "https://fixture.invalid" };
  const requests = [];
  const video_id = "abcdefghijk";
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push([new URL(url).pathname, body]);
    if (url.includes("/reddit/"))
      return Response.json({ schema_version: "reddit.v1", source: "reddit_oauth", posts: [], comments: [] });
    return Response.json({
      video_id, title: "Test", channel: "Test", channel_id: null, duration_s: 9,
      language: "de", language_kind: "manual", available_languages: ["de"],
      segments: [{ start_ms: 0, duration_ms: 400, text: "First" }], text: null,
      truncated: true, cached: false, next_start_ms: 450, window_start_ms: 0,
    });
  };
  const transcript = await client.executeYoutubeTranscript({ video_id, format: "segments" }, { env, fetch });
  assert.equal(transcript.details.response?.next_start_ms, 450, transcript.text);
  assert.ok(requests[0][1].max_chars > 0);
  for (const input of [{ action: "search", query: "fixture" }, { action: "thread", post_id: "abc", max_comments: 0 }]) {
    const result = await client.fetchReddit(input, undefined, { env, fetchImpl: fetch });
    assert.equal(result.status, "ok");
  }
  assert.deepEqual(requests[1][1], { query: "fixture" });
  assert.deepEqual(requests[2][1], { post_id: "abc", max_comments: 0 });
  const signal = AbortSignal.abort();
  await assert.rejects(client.executeYoutubeTranscript({ video_id }, { env, fetch, signal }), { name: "AbortError" });
  await assert.rejects(client.fetchReddit({ action: "search", query: "fixture" }, signal, { env, fetchImpl: fetch }), { name: "AbortError" });
  assert.equal(requests.length, 3);
  return { requests, transcript };
}

test("source and built SDK preserve requests, paging, evidence and cancellation", async () => {
  const built = await import("../dist/melon-data.mjs");
  assert.deepEqual(Object.keys(built).sort(), Object.keys(sdk).sort());
  assert.deepEqual(await researchContract(built), await researchContract(sdk));
});

test("scan follow-ups and ad coverage agree in source and build", async () => {
  for (const client of [sdk, await import("../dist/melon-data.mjs")]) {
    for (const pending_posts of [undefined, null, 0, 2]) {
      const result = { scan_id: "scan", pending_posts };
      assert.equal(client.socialScanContinuation(result), pending_posts === 0 ? undefined : "scan");
    }
    assert.equal(client.socialScanContinuation({}), undefined);
    assert.match(client.transcriptProgress({ truncated: true }).note, /No continuation/);
    assert.equal(client.transcriptProgress({ truncated: false }).note, undefined);
    assert.match(client.transcriptProgress({ truncated: true, next_start_ms: 42 }).note, /start_ms=42/);
    const response = { complete: false, partial: true, next_cursor: "old" };
    const repeated = { request: { cursor: "old" }, response };
    assert.match(client.adSearchProgress(repeated).note, /Partial coverage.*Stop this sweep/);
    const restart = { response, resolved_page_request: { page_id: "123" } };
    assert.match(client.adSearchProgress(restart).note, /page_id.*123/);
    assert.equal(client.adSearchProgress(restart).next, undefined);
    assert.equal(client.adSearchProgress({ response, next_request: { cursor: "new" } }).next, "new");
    assert.equal(client.adSearchProgress({ response: { complete: true } }).note, undefined);
  }
});

test("Reddit evidence preserves permalinks, community context and incomplete coverage", async () => {
  const post = { title: "Link", url: "https://example.org", evidence_url: "https://reddit.com/r/coffee/comments/abc" };
  const response = {
    source: "web_index", index_partial: true, comments_truncated: true, next_cursor: "more",
    subreddit: { name: "Coffee", url: "https://reddit.com/r/coffee/" },
    posts: [null, post, { url: 3 }], subreddits: [{ example_posts: [post] }],
  };
  for (const client of [sdk, await import("../dist/melon-data.mjs")]) {
    const { entries, note, next } = client.redditEvidence(response);
    assert.deepEqual(entries.map(e => e.url), [response.subreddit.url, post.evidence_url, post.evidence_url]);
    assert.match(note, /incomplete/);
    assert.match(note, /bounded comment sample/);
    assert.equal(next, "more");
    const text = client.formatReddit({ status: "ok", response });
    assert.ok(text.includes(note));
    assert.ok(text.includes(post.evidence_url));
    assert.ok(!text.includes(post.url));
  }
});
