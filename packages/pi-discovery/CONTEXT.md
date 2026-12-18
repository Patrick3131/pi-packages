---
owner: repo-maintainers
last_verified: 2026-12-01
applies_to: packages/pi-discovery/**
inherits_from: ../../CONTEXT.md
canonical_for: pi-discovery architecture
---

# pi-discovery — Context

Shared research code lives in [Melon Data](../melon-data/src). Keep only Pi registration, host permissions, sessions and rendering in this adapter. Both Pi adapters use [one exposure policy](../pi-shared/src/research-policy.ts).

The Pi entry point is `src/index.ts`. It registers tools from
`src/features/{ad-library,amazon,reddit,social,web-answer,web-search,youtube}/tools.ts`.
Multi-platform families keep one directory per platform (`ad-library/platforms/`
holds `meta/`, `linkedin/` and `google/`); the shared dispatch, unified schema
and transport stay at the ad-library feature root. Each feature owns its
schemas, clients, validation and formatting where applicable.
Shared environment configuration lives in `../melon-data/src/config.ts`. External adapters
import reusable Discovery clients and schemas from `@melonlabs/melon-data`.

Live instance: Dokploy `Tools` / `discovery-services`, JSON on
`http://10.8.0.1:18089` and `http://172.18.0.1:18089`. No API token.

`pi-packages/melon-data` exports the shared web_search_searxng tool descriptor and execution client so other harnesses reuse the coding-agent tool name, description and parameter schema.

Environment reads belong in src/config.ts. The registration policy gates opt-ins and checks project denials again at execution. Answer validates wire data,
keeps search evidence distinct from citations and never retries. Auth is server-owned.

Web answers default to a 180-second total server budget (up to 300 seconds)
and a 310-second HTTP timeout. Server admission allows two running and 32 waiting
requests; individual Codex turns remain capped at 60 seconds. Explicit HTTP
timeout overrides must still exceed the requested server budget by five seconds.

The shared answer descriptor explains question/instructions, returned-source cap and total server budget. It supports URL discovery without requiring a separate raw-search tool in every consumer.

## Ad Library

The tool accepts an ordered `items` array for batch submission or a `receipt` alone for polling.
Pi persists each logical submission in its agent directory, scoped to the project and Discovery origin, before sending one `POST /v1/ad-library/batches` with a private `Idempotency-Key`. A repeated tool call can recover its original receipt. Separate tool calls can intentionally submit identical selectors. After an ambiguous reply, Pi performs bounded reads at `GET /v1/ad-library/batches/by-key` using the same header. With Ad Library active, the next prompt in the project recovers undelivered receipts, including submissions interrupted by a process exit. Receipt reads use `GET /v1/ad-library/batches/receipt` with the `Batch-Receipt` header. The private headers must be redacted by infrastructure logging.

A missed acknowledgement stays pending for the recovery window. When it cannot confirm admission, Pi reports `submission_unconfirmed`. Redis owns the original work and read deadlines. A live Pi process retires private journal entries at expiry. If Pi exits, the next use of the project's journal removes expired records. A receipt can still be present in a Pi transcript after its server-side expiry.

The acknowledgement and evidence schemas are in `batch-receipt.ts`; the contract fixtures cover
partial receipts, duplicates, unresolved identities and the evidence required to verify a zero.

`ad_library` routes by platform. A Meta search accepts exactly one keyword,
domain or page_id and defaults to 10 ads. LinkedIn defaults to 24 ads and
accepts a keyword, company selector, payer or account owner. Google accepts
exactly one of domain or advertiser_id, defaults to 40 ads (limits below 40
rise to one whole page, disclosed via `max_ads_adjustment`), filters with
country (`anywhere` default) and media_type, and — unlike Meta — a domain
search continues through its cursor; completion is token-driven and
total_ad_count is advisory. Preview-carrying ads expose best-effort decoded
`ad_copy` whose `display_url` is Google's visible URL, never a destination;
undecodable overlays surface as `copy_unparsed`. A valid cursor
appears in a ready-to-use next_request. The unified tool defaults off;
enable with `DISCOVERY_AD_LIBRARY_ENABLED=1` or per-project `.pi/tools.json`.
The configured `DISCOVERY_AD_LIBRARY_TIMEOUT_MS` is a
floor (130000 by default); effective timeout includes 10000ms beyond the
server budget. No client retries. Results expose receipts, resolved-page
votes, partial results and truncation. Harness-neutral exports:
`searchAdLibrary`, `adsForAdvertiser`, `formatAdLibrary`, `searchLinkedInAds`,
`searchGoogleAds`, `AdLibraryClientError`. Errors preserve safe server codes
and Retry-After; caller abort remains AbortError. Live tests opt in with
`DISCOVERY_LIVE=1`.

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

## Social profile and post metadata

`social_profile` calls one profile query, `social_profile_posts` adds a bounded
listing + hydration sample, and `social_post` queries one exact post. All three are
Instagram/TikTok, default off, enabled by `DISCOVERY_SOCIAL_ENABLED=1/true` or the
project tool selection, and talk only to the Discovery API: Pi holds no Instagram,
TikTok, proxy, cookie or signer configuration. The service's own `SOCIAL_ENABLED` /
`SOCIAL_TIKTOK_ENABLED` gates remain authoritative, so a disabled server still
answers with a typed `social_disabled` error. TikTok profile and post are supported;
its signed listing can return a typed `social_verification_required` partial sample
while the server signer gate is incomplete.

`../melon-data/src/social/validation.ts` owns request selectors and response parsing. Requests
carry exactly one selector and an optional `platform: "instagram" | "tiktok"`
(default instagram);
omitted `timeout_ms` values resolve to 30000 (profile/post) or 120000
(profile-posts) before the fetch, `max_posts` resolves to 12, and URLs must be
canonical HTTPS Instagram or TikTok forms without userinfo, explicit ports,
percent-encoded paths, backslashes, traversal or reserved profile segments.
TikTok post selectors are `video_id` + author handle or the canonical
`/@handle/video/<id>` URL. Responses are validated against the documented
contract and rejected as `malformed` rather than defaulted; unknown extra fields
are preserved.

`src/config.ts` resolves `DISCOVERY_BASE_URL` plus a `DISCOVERY_SOCIAL_TIMEOUT_MS`
floor (130000 default). The HTTP budget is max(floor, effective server budget +
10000), so a 180000 ms sample gets 190000 ms. One fetch per call: no retries, no
rotation, no admission prediction and no health probe. Caller abort wins and stays
`AbortError`; the owned timer and abort listener are cleared on every exit.

`SocialClientError` mirrors the Ad Library error shape (code, status, serverCode,
requestId, retryAfterMs, reason) and never carries raw response or transport text.
HTTP 200 partial data stays `structuredContent.status = "partial"` with `isError`
unset and keeps `sample_failure.retry_after_s`; a 404 becomes `not_found` with the
exact `social_profile_not_found` or `social_post_not_found` code. Harness-neutral
exports: `getSocialProfile`, `getSocialProfilePosts`, `getSocialPost`,
`formatSocialProfile`, `formatSocialProfilePosts` and `formatSocialPost`.

The root Melon Data entry exports the Discovery social clients, formatters and tool
schemas, and the Ad Library schemas. Native Pi registration and UI rendering
stay outside that entry so other hosts can use the same wire contract.

## YouTube search and transcripts

`youtube_search` posts one bounded query to `/v1/youtube/search`; it returns one
provider page (max 20) and intentionally has no continuation. `youtube_transcript`
posts exactly one `video_id` or validated YouTube URL to
`/v1/youtube/transcript` and returns typed segments or joined text. Both are
default-on, enabled by the default unless `DISCOVERY_YOUTUBE_ENABLED=0/false/off/no`
or a project tool selection turns them off.

`../melon-data/src/youtube/validation.ts` mirrors the server selector rules and validates every
success response: canonical watch URLs/thumbnail hosts, video id, language tags,
nonnegative segment timings, unique available languages and exactly one rendering (segments or
text, never both). The client posts once with `redirect: error`, uses a
`DISCOVERY_YOUTUBE_TIMEOUT_MS` floor of 40000 ms or `max(floor, server budget +
10000)`, never retries and never probes health. Caller abort stays `AbortError`.
A 404 no-captions/unavailable is a typed `not_found`; disabled, queue-full,
blocked, upstream and timeout failures keep sanitized codes/reasons and an
advisory Retry-After.

Transcript windows preserve complete timestamp groups. Pi limits the decoded
HTTP transcript response to 64 MiB before parsing. Joined text is shown in full,
timed segments have a bounded text preview, and native structured output keeps
the complete API response.
Harness-neutral exports live in `src/features/youtube/client.ts` and `src/features/youtube/format.ts`; the
root Melon Data entry re-exports the clients, formatters, error, types and tool
definitions.

## Amazon listings and product detail

`amazon_new_releases`, `amazon_search` and `amazon_product` are default-off
clients for the server-owned Amazon routes; enable with `DISCOVERY_AMAZON_ENABLED=1`
or a project tool selection. `src/features/amazon/validation.ts` owns request selectors,
page bounds, canonical ASINs and additive response parsing; `../melon-data/src/amazon/client.ts` makes
exactly one HTTP exchange per call with a configurable timeout floor, no retry,
redirect refusal and caller-abort precedence. Listings return one provider page
(pages 1-5) with `rank_position` as page/listing position, not a sales rank;
New Releases has no date and search ordering is not a launch signal. A cache hit
reports zero usage, but the server cache and bootstrap are per worker.

`AmazonClientError` preserves the sanitized code, status, serverCode, requestId,
reason, Retry-After and per-call usage; 404 is `not_found`, while disabled,
blocked, upstream and timeout are error envelopes and are never retried.
`src/features/amazon/format.ts` bounds model text to 12000 characters, preserves the
policy caveats after truncation, pluralizes counts and renders null signals as
unknown. Harness-neutral exports live in `../melon-data/src/amazon/client.ts` and
`src/features/amazon/format.ts`; the root Melon Data entry re-exports the clients,
formatters, error, types and tool definitions. Live acceptance opts in with
`DISCOVERY_LIVE=1`.

Use native namespaces and deferred exposure for permitted families. Test explicit opt-outs through search and codemode. Keep SDK evidence independent of Pi.

Project opt-ins authorize discovery. Only explicitly named CLI tools bypass deferral in a general session with a native loader. Startup and tree navigation drop old pins without unloading successful native searches on that branch.
