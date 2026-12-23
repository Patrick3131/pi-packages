# Melon Data

Use Melon Data from Node.js to discover ads, search the web, retrieve public post and product data, or crawl pages. Node.js 22.19 or later is required.

```sh
npm install @melonlabs/melon-data
```

Installation and imports need no API credentials. Live requests require access to the selected service. For Meta ad discovery, set `DISCOVERY_BASE_URL` to your reachable Discovery service origin.

```js
import { adsForAdvertiser } from "@melonlabs/melon-data";

const result = await adsForAdvertiser(
  { domain: "example.com", max_ads: 10 },
  { env: process.env, signal: AbortSignal.timeout(30_000) },
);

console.log(result.ads.map(ad => ad.archive_id));
console.log({ partial: result.partial, truncation: result.truncation });
```

Active-only Meta reads reject responses with an explicitly inactive ad or a mismatched activity filter. Missing activity remains unknown.
When present, `coverage.complete` confirms inventory exhaustion without
reported gaps. Treat `coverage.is_lower_bound` as a sample and a null
`unique_ads` as unknown. Use `observed_at` for freshness. For page and
domain searches, mismatched advertiser rows produce a malformed response
error. Leave enough time for the server deadline if recovery is needed.

Crawl clients accept a Crawl4AI service configuration, a private working directory for evidence, and a cancellation signal. Service reachability, authentication and optional capabilities depend on your deployment. [Discovery configuration and clients](https://github.com/Patrick3131/pi-packages/tree/production/packages/pi-discovery) · [Crawler configuration and evidence](https://github.com/Patrick3131/pi-packages/tree/production/packages/pi-crawl4ai)

Pi users can install the Pi toolkit to load tools such as `ad_library`, `crawl` and `crawl_read`. Toolkit 0.5.0 exposes the same clients as `@patrick3131/pi-packages/melon-data`. [Pi toolkit](https://github.com/Patrick3131/pi-packages)

Use 0.2.2 or newer for standalone installs. Version 0.2.1 lacked a runtime
dependency for HTML parsing. The client includes Reddit search and threads,
YouTube channel and video lookups, transcripts and matching tool definitions.
Use `adLibrarySearchDefinition` for single-request adapters and
`adLibraryDefinition` for adapters that also implement batch receipts.

Ad Library errors expose safe validation metadata via AdLibraryClientError.validation. LinkedIn custom end dates must precede today in UTC. For before_today_utc, validation.latest gives the latest permitted YYYY-MM-DD.

## Shared operations

Pi loads feature sources from this workspace. Node and Eve import the same operations through the published entry. Use executeYoutubeTranscript, executeSocialProfilePosts and executeWebAnswer for the shared request defaults and bounded model output. Raw clients remain available for data processing. Callers supply configuration and cancellation. Hosts own permissions, paths and session persistence.
