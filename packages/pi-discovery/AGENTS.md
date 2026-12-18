---
owner: repo-maintainers
last_verified: 2026-12-01
applies_to: packages/pi-discovery/**
inherits_from: ../../AGENTS.md
canonical_for: pi-discovery package conventions
---

# pi-discovery — AGENTS.md

Shared research code lives in [Melon Data](../melon-data/src). Keep only Pi registration, host permissions, sessions and rendering in this adapter. Both Pi adapters use [one exposure policy](../pi-shared/src/research-policy.ts).

## Purpose

Search, server-owned Luna research, Ad Library, Instagram/TikTok metadata, YouTube and Amazon tools.

Keep each tool family in `src/features/<feature>/`, with Pi registration in
`tools.ts`. Assemble the extension in `src/index.ts`. Multi-platform families
keep one directory per platform under `platforms/` (`ad-library/platforms/`
holds `meta/`, `linkedin/` and `google/`, each with `client.ts` and `schema.ts`);
the shared tool dispatch, unified schema and transport stay at the feature root.

## Rules

`ad_library`, `social_profile`, `social_profile_posts`,
`social_post`, `youtube_search`, `youtube_transcript`, `amazon_new_releases`,
`amazon_search` and `amazon_product`. Every provider-backed tool talks only to the discovery API; no provider secrets.

- Social tools support Instagram and TikTok. Send exactly one selector, never a
  caller-built upstream URL, and keep canonical URL validation mirrored between
  client and service. Keep TikTok nullable/metrics semantics intact.
- Do not add `web_fetch`, Brave API search, or xAI search.
- Default tools **off**, except the Reddit tool and the YouTube tools. YouTube accepts an
  explicit `DISCOVERY_YOUTUBE_ENABLED=0/false` opt-out; Amazon tools default off
  and need an explicit environment, project or settings opt-in.
- Default URL is the VPN bind, not localhost.
- Default engines are `brave,duckduckgo`.
- Keep MIT attribution to `pi-searxng-search`.

## Commands

```bash
npm test --workspace=packages/pi-discovery
npm run typecheck --workspace=packages/pi-discovery
```

`typebox` is supplied by Pi; declare it as a peer, not a runtime dependency.

Environment reads belong in src/config.ts. The registration policy gates opt-ins and checks project denials again at execution. Answer validates wire data,
keeps search evidence distinct from citations and never retries. Auth is server-owned.

Keep the default HTTP timeout above the maximum exposed server budget. Queue
waiting belongs to the total request deadline; execution is separately bounded
by the service. Submit each logical operation once. Batch recovery may retry a read-only lookup within the original retention window.

The Ad Library batch workflow accepts 1–24 first-page items and explicit receipt reads.
Keep routing, credentials and worker internals in Discovery. Validate bounded receipts
before projecting evidence into Pi text and structured output. Preserve submitted positions,
identity uncertainty and the denominator for every sampled finding. Journal each batch before dispatch. Recover interrupted admissions using the same private key and disclose only the receipt in Pi output.

The LinkedIn client shares the Ad Library gate and transport. Preserve its 24-ad page minimum, opaque cursor, provider identity and nullable transparency fields.

The Google client shares the same gate and transport. Exactly one of `domain`
or `advertiser_id` selects; `country` is an ISO alpha-2 code or `anywhere`, and
`media_type` filters creatives. Preserve the 40-ad page minimum disclosed via
`max_ads_adjustment`, token-driven completion (`total_ad_count` is advisory),
zero-ads-for-unknown-advertisers, `copy_unparsed` as the overlay-drift tripwire,
and `ad_copy.display_url` as Google's visible URL, never a click-through
destination. Unlike Meta, a Google domain search continues through its cursor.

Ad Library defaults off. Its HTTP timeout is max(configured 130000ms floor, server
budget + 10000ms), supporting 180000ms requests with 190000ms client budgets.
Preserve AbortError, sanitized server codes, receipts, partial and truncation.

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

Social routes default off via `DISCOVERY_SOCIAL_ENABLED`. `DISCOVERY_SOCIAL_TIMEOUT_MS`
is a 130000ms floor; an omitted tool timeout resolves to the route default (30000
profile/post, 120000 profile-posts) and the HTTP budget is max(floor, effective server
budget + 10000), reaching 190000ms for 180000ms samples. No Instagram/TikTok, proxy, cookie
or query-id configuration belongs in Pi.

An Instagram sample can include a UUIDv4 `scan_id` and `pending_posts`.
The same tool accepts only `scan_id` for a single read of saved worker results.
Keep explicit scan reads independent of automatic retries.

Preserve the full social wire contract in structured output: ids/platform/observed_at,
profile and post records, media reference URLs, nullable counts, requested/returned
counts, tri-state `has_more_posts`, `failed_posts`, `sample_failure` including
`retry_after_s`, truncation/warnings order and timings. HTTP 200 partial data is
`status: partial` with `isError` unset; only failed HTTP/client calls are errors, and
404 keeps the exact route-specific `not_found` code. `partial` is not a retry signal:
no client retries, waits, rotation or reacquisition, and no `Retry-After` on HTTP 200.

Model-visible social text stays under 12000 characters with at most five post previews
of 300 caption characters and an explicit shortening label. Keep null/zero/hidden
counts, actual post authors and unknown continuation visible, and never present pinned
encounter order as the latest chronological posts.

YouTube tools use the discovery API only. `youtube_search` is one provider page
(up to 20, no continuation); `youtube_transcript` accepts exactly one video id or
YouTube URL and returns typed segments or joined text. The HTTP budget is
max(40000ms floor, effective server budget + 10000ms). No client retries, session
rotation, direct YouTube egress or health probing. A 404 no-captions/unavailable
is `status: not_found` and is not a retry signal; 401/429/502/504 keep sanitized
codes, reasons and Retry-After. Show joined transcript text in full and keep every
returned segment in structured output. Never log or return a caption URL or
provider diagnostics. The transcript API counts Unicode code points, including one
space between rendered segments. The first timestamp group can exceed the requested
window. Bound the decoded HTTP body before parsing.

The default-permitted `reddit` tool covers four on-demand read actions. Use Discovery only,
preserve source and canonical citation URLs, and keep the full returned data in
structured output. Show server rate limits without retrying.

For indexed Reddit snippets, prefer the supplied evidence permalink. On Amazon
New Releases, keep ranked ASINs without rendered cards separate from populated
items and accept older responses that omit candidate coverage.

Use native namespaces and deferred exposure for permitted families. Test explicit opt-outs through search and codemode. Keep SDK evidence independent of Pi.

Treat project true as provider permission only. With a native loader, discard legacy research pins and retain branch loads from successful tool searches.
The global web researcher's child-only extension may opt its own session into web search and answers. Keep explicit denials effective and both research policies identical.

Read `researchTools.optIn` only from optional host `getSettings()`. Keep
both research policies byte-identical. Hard configuration denial stays first. Settings grants never preload
schemas or grant children tools. Host arrays replace, not concatenate; document
`[]` clearing and malformed-list typo risks. Environment defaults, project
`/tools enable`, and settings opt-in are alternatives, never ways around denials.

Keep LinkedIn custom date corrections in UTC. Only format allowlisted Discovery validation metadata.
