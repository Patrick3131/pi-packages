# pi-discovery

Shared research code lives in [Melon Data](../melon-data/src). Keep only Pi registration, host permissions, sessions and rendering in this adapter. Both Pi adapters use [one exposure policy](../pi-shared/src/research-policy.ts).

Direct SearXNG search (`web_search_searxng`), server-owned Luna research
(`web_answer`), Meta, LinkedIn and Google Ad Libraries, Instagram/TikTok public metadata, YouTube
search/channels/transcripts, and Amazon New Releases/search/product detail.
Search, answer, Ad Library, social and Amazon tools default off; Reddit and YouTube
default to on-demand access with native search or codemode.
Project and settings opt-ins grant access on demand. Old true values never force a direct declaration with a native loader.
Enable the default-off tools with project `.pi/tools.json`, explicit host
selection, `researchTools.optIn` settings (below), or env defaults:

```json
{ "web_search_searxng": true, "web_answer": true }
```

```bash
DISCOVERY_WEB_SEARCH_ENABLED=1 DISCOVERY_WEB_ANSWER_ENABLED=1 pi
```

Explicit environment or project false blocks direct and nested calls, including saved selections. Unset an off flag before opting in. `/tools enable <name>` writes the project opt-in for a default-off tool, including one currently hidden; the tool registers as deferred on the next load, so run `/reload` or start a new session. Use `/tools explain reddit` for diagnosis.


### Research availability settings

Pi's effective settings can grant default-off tools without project `tools.json`
writes:

```json
{"researchTools":{"optIn":["ad_library"]}}
```

Use exact registered names (case-sensitive, no family names or globs). Read from
Pi's `getSettings()` snapshot: agent-dir `settings.json`, trusted project
`.pi/settings.json`, and host overrides. On older hosts without that API this
settings tier has no opinion. Edit settings then `/reload` or start a new session.
Object properties merge, but a supplied `optIn` array **replaces** its inherited array:
`optIn: []` clears inherited opt-ins; omitted `optIn` inherits it.

Resolution, first applicable denial then permission:
1. Hard environment/configuration denial.
2. Explicit CLI exclusion (negative wins a matching positive).
3. Project `false` or invalid/unreadable `.pi/tools.json`.
4. Existing preset restriction (specialist exposure; execution checks in all sessions).
5. Existing interactive approval requirement.
6. Explicit CLI/specialist pin, within the host's allowed set.
7. Project `true`, outside delegated children.
8. Effective `researchTools.optIn`, outside delegated children.
9. Existing capability default; default-off tools otherwise stay hidden.

Opt-ins grant permission, not declarations: with a native loader tools remain
on demand; the existing direct fallback applies without a loader, preset or
restored loadout. Children ignore project/settings grants, but retain explicit
pins and obey denials. Missing keys mean no opinion, not an allowlist.

Malformed `researchTools` blocks (null, arrays or non-objects) are ignored.
Non-array lists are ignored separately; non-string/blank entries are skipped,
duplicates deduplicated and unknown keys/names ignored. Names are not trimmed or
normalized.
Invalid settings-file JSON follows Pi's scope-load error behavior. No files are
repaired or written by inspection. Permission is not proof of backend health.

| Configuration                   | Default               |
| ------------------------------- | --------------------- |
| DISCOVERY_BASE_URL              | http://10.8.0.1:18080 |
| DISCOVERY_WEB_ANSWER_TIMEOUT_MS | 310000                |
| SEARXNG_URL                     | http://10.8.0.1:18089 |
| SEARXNG_ENGINES                 | brave,duckduckgo      |

Private/VPN network access is required. No API bearer token or local Codex login.
The discovery server owns account credentials and always selects gpt-6-luna.
There is no model fallback or client retry. The old search enablement env aliases
are removed; update callers to DISCOVERY_WEB_SEARCH_ENABLED.

## Ad Library

For an individual lookup, pass `platform` to `ad_library`. For example,
`{"platform":"meta","domain":"example.com"}` resolves an advertiser,
`{"platform":"linkedin","account_owner":"Microsoft"}` searches by account
name and `{"platform":"google","domain":"example.com"}` sweeps Google's
Ads Transparency Center. The tool defaults to 10 ads on Meta, 24 on LinkedIn
and 40 on Google. When the API supplies a continuation, pass `next_request`
back unchanged. The response keeps the original selector, filters and effective
request arguments for that next call.
Meta domain lookup is single-pass. Start a page ID search to paginate.
Unlike Meta, a Google domain search continues through its own cursor.

### Batch lookups

Pass `items` to `ad_library` to submit up to 24 first-page lookups together. Each item takes its platform's selectors and filters. For example:

```json
{"items":[{"platform":"meta","domain":"example.com"},{"platform":"linkedin","account_owner":"Example"}]}
```

Pi returns a receipt and its expiry in the tool result. By default Discovery gives the batch five minutes to run and another 15 minutes for reading results. Pass `{"receipt":"<receipt>"}` to read the latest results, including any completed rows while other lookups are waiting. Each row keeps its submitted position, even for repeated lookups. A verified zero applies only to its selector and filters. Format and call-to-action breakdowns count the inspected ads, and the provider's library total is reported separately.

Pi saves the request privately before submitting. If the reply is lost, it checks whether Discovery accepted the original batch. After a Pi restart, enable Ad Library in the same project and send a prompt to receive any recovered receipt. An early miss stays pending until the next check or expiry. Starting a new batch is an explicit action and can repeat searches.

The agent sees the receipt and can read it from another session before expiry. Treat it as private because anyone with the receipt and access to the private service can read the batch. The submission key stays inside Pi and Discovery.

Batch lookups require Discovery's batch API. Use individual searches for pagination and optional ad details.

### LinkedIn

Enable `ad_library` with `DISCOVERY_AD_LIBRARY_ENABLED=1`, `/tools enable
ad_library` in the project, or `--tools +ad_library` for one run. It registers
either way; the project, environment or CLI selection decides whether it is
reachable. Search by keyword, company page ID, LinkedIn company URL or slug, or
use payer/account-owner filters. Set `include_transparency` to request available
impression ranges and targeting. Limits below 24 are raised to one LinkedIn
page and disclosed. Pass `next_cursor` with the original selector and filters
to continue. The structured result retains every returned ad and page receipt.
The preview discloses cards whose identity could not be recovered.
Node consumers import `searchLinkedInAds` from `@melonlabs/melon-data`.

### Google

Google Ads Transparency shares the same tool: supply exactly one of `domain`
(a bare hostname) or `advertiser_id` (an `AR…` id from the Transparency Center).
`country` accepts an ISO 3166-1 alpha-2 code or `anywhere` (the default);
`media_type` filters `text`, `image`, `video` or `all` (default). Limits below
40 are raised to one whole 40-ad page and disclosed through `max_ads_adjustment`.
Unknown advertisers report zero ads, never 404. `total_ad_count` is Google's
declared total — advisory only; completion is token-driven, so stop when
`complete` is true or no `next_request` is supplied.
A Google continuation that returns the same unresolved cursor keeps the result
incomplete. Pi leaves the token available for manual recovery.

Ads whose variants carry a preview URL also expose `ad_copy` — `headline`,
`description`, `display_url` (Google's _visible_ URL, never a click-through
destination), sitelink `extras` and `truncated` — decoded best-effort from the
preview overlay. Undecodable overlays surface as the envelope's `copy_unparsed`
counter: growth without a known cause means overlay drift, not silently missing
copy. Image ads carry sanitized variant image URLs with dimensions; raw HTML
and media bytes are never fetched.

Node consumers import `searchGoogleAds` from `@melonlabs/melon-data`.
## Model tool

web_answer accepts query (trimmed 1–8000 chars), instructions (max 4000),
max_sources (integer 1–20, default 5), timeout_ms (5000–300000, default 180000).
The total server budget includes queue time; the service defaults to two running
requests and 32 waiting, with each Codex turn capped at 60 seconds. The default
HTTP deadline covers even the maximum five-minute server budget.
The HTTP deadline must be at least 5000 ms longer than the server deadline.
Cancellation/deadline cover fetch and response body. Calls use redirect:error.
The configured discovery URL is an http(s) origin, without credentials/path/query.

The result is final model text plus structured search results, gaps, searches,
optional usage, identity/provenance and timings. Search results are candidates,
not citation annotations or proof that every page supports the answer. No prose
URL extraction or fabricated spans. Empty results and gaps stay visible. Use
search for URL enumeration, answer for synthesis, crawl to verify pages. Avoid
parallel bursts that consume shared account quota.

Failures distinguish invalid request, disabled endpoint, server Codex auth, busy
capacity, account quota, upstream, timeout, transport and malformed response.
Retry-After is advisory; no retry is performed. Pi receives safe isError results;
caller cancellation remains AbortError.

## Harness-neutral export

Use the standalone SDK from version 0.1.0, or import the same functions from the toolkit’s `/melon-data` subpath starting at version 0.5.0. [Release and installation guide](../../README.md#melon-data-for-node-applications)

```ts
import {
  askWeb,
  formatWebAnswer,
  WebAnswerClientError,
} from "@melonlabs/melon-data";
const started = Date.now();
const answer = await askWeb(
  { query: "Find the Python documentation" },
  { signal },
);
const { text, details } = formatWebAnswer(answer, Date.now() - started);
```

askWeb accepts explicit env, fetch, signal and HTTP timeoutMs options. Wire
metadata keeps snake_case. Runtime error class and TypeScript types are exported.
The bundle has no Coding Agent/TUI runtime requirement.

```bash
npm test --workspace=packages/pi-discovery
npm run typecheck --workspace=packages/pi-discovery
DISCOVERY_LIVE=1 npm test --workspace=packages/pi-discovery
```

Default tests never call the network. Explicit live mode fails on unreachable
services. Package replaces pi-searxng directly; no backward compatibility layer.
Search implementation retains MIT attribution to pi-searxng-search.

The answer keeps its inline links. The extra list is labeled retrieved results,
may include uncited pages, and defaults to five entries (explicit max_sources up
to 20 still works). Absence from this capped list says nothing about whether an
inline link supports a claim. results_truncated describes list clipping only.
Model-facing text and TUI include observed web-action count and server total
time; actions can include search, open and find. Queries, token usage, detailed
timings and client wall time remain available in details without cost estimates.

### Meta

With `platform: "meta"`, supply exactly one of `keyword`, `domain` or `page_id`.
Meta accepts country, active_only, max_ads (1–300, default 10) and timeout_ms
(5000–180000, default 120000).
Limits of 1–9 use a cap of 10. The summary and structured
`max_ads_adjustment` report the change. The tool defaults off;
enable with `DISCOVERY_AD_LIBRARY_ENABLED=1` or per-project `.pi/tools.json`.
The configured `DISCOVERY_AD_LIBRARY_TIMEOUT_MS` is a floor (130000 by default);
effective timeout includes 10000ms beyond the server budget. No client retries.
Results expose receipts, resolved-page votes, partial results and truncation.
Harness-neutral exports: `searchAdLibrary`, `adsForAdvertiser`, `formatAdLibrary`,
`AdLibraryClientError`. Errors preserve safe server codes and Retry-After;
caller abort remains AbortError. Live tests opt in with `DISCOVERY_LIVE=1`.

Ad Library model-visible output includes landing domains/URLs, page IDs, ad copy
and supplied image/video/carousel previews. Native outputSchema/structuredContent
exposes all API-returned ads and metadata to codemode. Text previews are bounded
and explicitly shortened; structured data remains available. Counts are samples,
not total active inventory. Domain not-found/ambiguous outcomes preserve server
codes and are normal lookup outcomes, never proof that a brand has no ads.

API 0.3.1 resolves dynamic template copy using one representative card. Preserve
`template_fields` and zero-based `representative_card_index` in structured
output; the text formatter labels this source and shows its product landing
URL separately. Unresolved copy is null. Legacy template strings are labelled
unavailable in text previews. DCO cards may be variants, not carousel slides.

## Instagram and TikTok profile and post metadata

Three default-off tools query the server-owned social routes. Pi never contacts
Instagram or TikTok and holds no provider, residential-proxy, cookie or signer
credentials. TikTok is a first-class platform in the schemas, formatters and
validation; its signed listing may still return a typed
`social_verification_required` partial sample while the server signer gate is
incomplete.

| Tool                   | Route                         | Selection and bounds                                                                                      |
| ---------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| `social_profile`       | POST /v1/social/profile       | platform; username or profile URL; timeout_ms 5000–60000                                                  |
| `social_profile_posts` | POST /v1/social/profile-posts | platform; username or profile URL; max_posts 1–50 (default 12); timeout_ms 5000–180000                    |
| `social_post`          | POST /v1/social/post          | Instagram shortcode/URL or TikTok `video_id` + author `username` / TikTok post URL; timeout_ms 5000–60000 |

Enable with `DISCOVERY_SOCIAL_ENABLED=1` or per-project `.pi/tools.json`; the
server's own `SOCIAL_ENABLED` gate stays authoritative, and a disabled server
returns a typed `social_disabled` error. Each call sends exactly one selector
(plus optional `platform: "instagram" | "tiktok"`) to exactly one route after
local validation: canonical HTTPS hosts, no userinfo, explicit ports,
percent-encoded paths, backslashes, traversal or reserved profile segments, and
URLs up to 512 characters. TikTok URLs are `https://www.tiktok.com/@<handle>` or
`/@<handle>/video/<id>` and reject query/fragment strings; TikTok handles are
1–24 characters and a post needs its author handle.

`DISCOVERY_SOCIAL_TIMEOUT_MS` is a 130000 ms floor. Omitted tool timeouts resolve to
the route default (30000 for profile/post, 120000 for profile-posts), and the HTTP
budget is `max(floor, effective server budget + 10000)`, so a 180000 ms sample uses
at least 190000 ms. Caller abort always wins and stays `AbortError`.

`social_profile` is one query (identity and counts; TikTok adds
`total_like_count`). `social_profile_posts` lists and, for Instagram, hydrates up
to `max_posts` candidates; TikTok's signed listing is non-hydrating behind its
server gate. Results are a bounded sample in upstream encounter order: pinned
posts may lead, so never present them as the latest chronological posts. TikTok
`shortcode` is null, `like_counts_hidden` is null, and `music`, `hashtags`,
`share_count`, `collect_count`, `is_ad` and `is_aigc` are additive fields.
Continuation is tri-state (`has_more_posts`: true, false or null for unknown).

An Instagram response can include a `scan_id` and `pending_posts`. A null
pending count means the queue could not be read. Pass only that ID to
`social_profile_posts({ scan_id })` to issue one GET to
`/v1/social/profile-posts/{scan_id}`. The result includes completed posts,
failures, the number still pending, and `finished`. This lookup reads saved
results. An expired or unknown scan returns `social_scan_not_found`.

Model-visible text is bounded to 12000 characters with at most five post previews
and 300 caption characters each, and labels shortening explicitly. It preserves
private profiles, null/zero/hidden counts, actual post authors, warnings about
pinned order and expiring media URLs, and unknown continuation. Native
outputSchema/structuredContent carries the complete response, including ids,
`observed_at`, profile/post/media references, `failed_posts`, `sample_failure`
with `retry_after_s`, truncation/warnings order and timings.

HTTP 200 partial data is `status: partial` with `isError` unset; only failed HTTP or
client calls are errors. A 404 becomes `status: not_found` with the exact
`social_profile_not_found` or `social_post_not_found` code, which is not proof of a
private account. `partial` is not a retry signal: this client never retries, waits,
rotates proxies or reacquires because a sample is partial, and it ignores a
`Retry-After` header on HTTP 200 while keeping `sample_failure.retry_after_s`. An
actual HTTP 429 reports the sanitized delay as advisory `retryAfterMs`.

Harness-neutral exports: `getSocialProfile`, `getSocialProfilePosts`,
`getSocialPost`, `formatSocialProfile`, `formatSocialProfilePosts`,
`formatSocialPost` and `SocialClientError`. Each accepts injected `env`, `fetch`
and `AbortSignal` and returns typed API data without TUI dependencies.

## YouTube search, channels, transcripts and video metadata

Four tools query the server-owned YouTube routes. Pi never contacts YouTube and
holds no YouTube, residential-proxy, cookie, Data API or signer credentials. All
four are default-on; set `DISCOVERY_YOUTUBE_ENABLED=0` (or false/off/no) or a
project `.pi/tools.json` false to opt out.

| Tool                 | Route                       | Selection and bounds                                                                                                                                               |
| -------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `youtube_search`     | POST /v1/youtube/search     | query 1–200 chars; max_results 1–20; language/region; timeout_ms 5000–30000                                                                                        |
| `youtube_channel`    | POST /v1/youtube/channel    | exactly one channel_id, handle or strict channel URL initially; or channel_id + cursor; language/region; timeout_ms 5000–30000; no max_videos                      |
| `youtube_transcript` | POST /v1/youtube/transcript | exactly one video_id or YouTube URL; language; format text (default)/segments; max_chars 1000–300000; start_ms 0–86400000; timeout_ms 5000–30000 |
| `youtube_video`      | POST /v1/youtube/video      | exactly one video_id or YouTube URL; timeout_ms 5000–30000; no batch selector                                                                                      |

`youtube_video` returns one video's exact ISO 8601 `published_at`, description,
duration, view/like/comment counts, `live_status`, tags and category. The text
shows a bounded description preview; structured output keeps the full
description, and `description_truncated`/`tags_truncated` say when the server
applied its own cap. It never fetches comments or a transcript. Channel text
includes `published_at` where the provider returned it and says plainly when a
row only has relative `published_text`.

The server needs its own YouTube Data API key for this route. Without it the call
fails with 503 `youtube_metadata_unavailable` and a reason such as
`data_api_key_missing` or `data_api_quota_exceeded`; that is a server
configuration/quota condition, not a video-based retry signal, and search,
channel and transcript keep working.

Search is deliberately one provider page of up to 20 videos: there is no `page`
or continuation. `captions_advertised` is the provider caption badge, not a
transcript guarantee; `has_captions` remains an optional one-release alias.
Channel pages return metadata, optional about data and at most 30 recent videos.
Use the returned `next_cursor` with the same `channel_id` for the next page.
There is intentionally no `max_videos`: a provider page is 30, and truncating it
would make the cursor skip records. A channel page never fetches transcripts;
call `youtube_transcript` once for each chosen `video_id`. `about: null` still
means the videos are valid. `cursor_overflow: true` means more videos exist but
paging is unavailable.

Transcripts resolve `video_id` or `watch?v=`, `/shorts/`, `/embed/` and
`youtu.be/` URLs locally. An omitted language no longer picks "the first track":
the server serves the video's original audio track, then English, then the first
manual track, and the tool prints a mismatch line when an explicitly requested
language was unavailable. `format` defaults to `text`, because timings make a
segment response about six times larger. The window defaults to 300000 Unicode
code points for text and 12000 for segments, counting one space between segments.
The first timestamp group stays whole even when it exceeds `max_chars`.
The first line says `FULL n chars` or `PARTIAL n of m chars (p%)` with the
resume `start_ms`. An empty window after the last segment is valid and complete.
Pi reads up to 64 MiB of decoded HTTP response data per transcript.

`DISCOVERY_YOUTUBE_TIMEOUT_MS` is a 40000 ms floor. Omitted tool timeouts resolve
to 30000 ms, and the HTTP budget is `max(floor, effective server budget + 10000)`.
No client retries, waits, rotates sessions or probes health. HTTP 404
`youtube_no_captions`, `youtube_unavailable`, `youtube_channel_not_found` and
`youtube_video_not_found` are `status: not_found` with the exact server code and
are not retry signals; the channel and video tools use tool-specific copy. 503
`youtube_metadata_unavailable` reports the allowlisted reason. 401
`youtube_disabled`, 429
`youtube_queue_full`, 502 `youtube_blocked`/`youtube_upstream` and 504
`youtube_timeout` are error envelopes with the safe reason and Retry-After when
present. Caller abort stays `AbortError`.

Model-visible text is bounded to 12000 characters for list-shaped results.
Channel text always includes all returned video ids/titles and the cursor
instruction, with a ≤600-character about excerpt; the full description and
records stay in structured output. Transcript text is exempt from that cap
because the transcript is the payload: it says `FULL`/`PARTIAL`, how many
characters were served and the total, and it never re-clips a server window.
Native outputSchema/structuredContent keeps the complete response. Harness-neutral
exports: `searchYoutube`, `getYoutubeChannel`, `getYoutubeTranscript`,
`getYoutubeVideo`, `formatYoutubeSearch`, `formatYoutubeChannel`,
`formatYoutubeTranscript`, `formatYoutubeVideo`, `YoutubeClientError`, the tool
definitions and their parameter/response types.

The package is `0.11.1`; the provider verbs remain separate so intent, cost and
failure surfaces stay explicit.

## Amazon New Releases, newest search and product detail

Three default-off tools query the server-owned Amazon routes. Pi never contacts
Amazon and holds no Amazon, proxy or cookie credentials; the discovery API is a
private/VPN service, so the `DISCOVERY_BASE_URL` origin must be reachable over
the VPN. Enable the client tools with `DISCOVERY_AMAZON_ENABLED=1` (or `true`)
or a project `.pi/tools.json` true; the server's own `AMAZON_ENABLED` gate
defaults false and stays authoritative, and a disabled server returns a typed
`amazon_disabled` error.

| Tool                  | Route                        | Selection and bounds                                                                                                            |
| --------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `amazon_new_releases` | POST /v1/amazon/new-releases | node: department slug (`baby-products`) or slug/numeric; page 1–5; timeout_ms 5000–60000 (default 30000)                        |
| `amazon_search`       | POST /v1/amazon/search       | keyword 1–120; node: numeric browse node or slug/numeric only; page 1–5; sort newest (default)/relevance; timeout_ms 5000–60000 |
| `amazon_product`      | POST /v1/amazon/product      | asin: 10 characters, canonicalized to upper case; timeout_ms 5000–60000                                                         |

| Configuration               | Default            |
| --------------------------- | ------------------ |
| DISCOVERY_AMAZON_ENABLED    | false              |
| DISCOVERY_AMAZON_TIMEOUT_MS | 40000 (HTTP floor) |

`DISCOVERY_AMAZON_TIMEOUT_MS` is a 40000 ms floor. Omitted tool timeouts resolve
to 30000 ms and the HTTP budget is `max(floor, effective server budget + 10000)`.
A bare department slug is rejected for `amazon_search`: Amazon's `rh=n:` filter
needs a numeric browse node, so a slug would be silently ignored. Each call is
exactly one HTTP exchange to exactly one route: no client retries, no wait, no
session rotation, no health probe. Caller abort always wins and stays
`AbortError`.
Live tests opt in with `DISCOVERY_LIVE=1`.

All responses carry `schema_version: "amazon.v1"` and a per-call
`usage: {decoded_bytes, wire_bytes, wire_estimated, requests}` (plus
optional `wire_incomplete`); a cache hit
reports `cached: true` with zero requests and zero wire bytes. The cache and its
one-time bootstrap (~175 KB) are per server worker: an identical repeat may
dispatch if it lands on another worker, and the first call on each worker is
charged for its bootstrap. Usage is per call, so sum it across pages. Measured
pages are ~119 KB (New Releases), ~242 KB (search) and ~345–409 KB (product).
Listings return up to 60 items with `asin`, `title`, `brand`, `price`,
`price_amount`, `currency`, `rating`, `review_count`, `rank_position` (listing
position, not a sales rank), `badge`,
`sponsored`, `image_url`, `product_url`, `node`, `source` and `fetched_at`.
Product responses add `brand`, `manufacturer`, `seller_name`, `sold_by_amazon`,
`date_first_available`, `release_date`, `variation_parent_asin`,
`variation_count`, `category_path`, `best_sellers_rank`, `bullet_points`,
`has_brand_store`, `has_video`, `subscription_available` and `warnings`.

On New Releases, `unrendered_candidates` supplies ranked ASINs discovered
alongside the populated cards. The preview distinguishes the two groups and the
structured response keeps the full candidate list when the service supplies it.

Two caveats belong to the data, not the transport. New Releases has no byline or
date: `brand` is usually null and no launch date is present, so diff successive
sweeps for new ASINs instead of dating a launch from the listing. Newest-sorted
orders churn between sweeps, and relevance ordering is still only one bounded
page; both are discovery only and never a launch signal. `date_first_available`
is sparse provider evidence — brand-new ASINs
usually omit it — so combine first-seen sweep diffs with it, collapse variations
via `variation_parent_asin`/`variation_count` before counting brands, and enrich
only the ASINs that came from a listing.

Errors are one fixed table: 400 `amazon_invalid_request`; 401 `amazon_disabled`;
404 `amazon_not_found` (`delisted`); 429 `amazon_queue_full` with `Retry-After: 1`;
502 `amazon_blocked` (`browser_check`, `captcha`, `rate_limited`, `http_<status>`,
`transport`, `proxy_missing`, `proxy_unavailable`) or `amazon_upstream` (`layout_change`, `schema`,
`body_too_large`, `empty_page`, `http_<status>`); 504 `amazon_timeout`
(`deadline`). A 407 response or a CONNECT 407 is `proxy_unavailable`, never
Amazon's own status. 404 is `status: not_found` and is not a retry signal; 401/429/502/504
are error envelopes with the sanitized reason, request id and per-call usage, and
any `Retry-After` is advisory only — this client never retries or waits, and a
later identical call may still succeed after a transient proxy block.
Model-visible text is bounded to 12000 characters and states the New Releases
and search caveats, the sparse `date_first_available` evidence, the cached flag
and the per-call usage bytes/requests (including `wire_incomplete` when the
server flags it). Native outputSchema/structuredContent keeps every returned
record, bullet, rank, warning and additive server field. Harness-neutral exports:
`newAmazonReleases`, `searchAmazon`, `getAmazonProduct`, `formatAmazonListing`,
`formatAmazonProduct`, `AmazonClientError`, the tool definitions and their
parameter/response types.

## Reddit research

The `reddit` tool is available on demand by default. Set `DISCOVERY_REDDIT_ENABLED=0` to block it. It uses `DISCOVERY_BASE_URL` with the
same VPN default as other Discovery tools.

- `search` finds posts by topic and optionally scopes results to a subreddit.
- `thread` opens a post or a specific comment branch by Reddit permalink or ID.
- `find_subreddits` finds communities by topic.
- `subreddit` reads community metadata and a small listing of posts.

Tool results include citation URLs, the acquisition source, and any listing
cursor or comment truncation. Provider authentication is owned by the server.

Post search accepts `subreddit`, `time`, and up to ten `exclude_subreddits`.
Use `relevance` for topical search or `engagement` to rank one bounded Reddit
relevance sample by score and comment count. Engagement has no cursor.
Other sorts use Reddit ordering. An excluded page can still have a cursor.
Post previews show available dates, scores, and comment counts. Indexed dates
and source engines are labeled separately. SearXNG positions describe its
returned order.
For indexed snippets, Pi displays the matching comment or post permalink.
When an index engine failed, the preview flags incomplete coverage.

For one known LinkedIn ad, use `ad_library` with `{"platform":"linkedin","ad_id":"1350063876"}`. The structured result contains `response.ad`. A failed continuation can return `next_request` for manual retry with the same filters and token.
