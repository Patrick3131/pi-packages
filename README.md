# Pi packages

Install one Git package for Pi 1.10+ or use the standalone [Melon Data SDK](packages/melon-data) in Node.

## Installation

```
pi install git:github.com/Patrick3131/pi-packages
pi update git:github.com/Patrick3131/pi-packages
```

Run `/reload` in existing sessions. Keep one installation and preserve saved extension filters.

## Packages

- [Discovery](packages/pi-discovery) provides search, web answers, ads, social, YouTube, Reddit and Amazon.
- [Crawl](packages/pi-crawl4ai) saves browser evidence and reads precise ranges.
- [Toolkit](packages/pi-toolkit) provides `/tools`, `/preset`, inline actions, skill mentions and `/overview`.
- [Work](packages/pi-work) provides `/work`, templates and shared skills.
- [Delegation](packages/pi-delegation) supplies guidance when delegation is available.
- [Recap](packages/pi-recap) exports conversations locally.

## Research in Pi 1.10

Use `/tools list` and `/tools explain crawl_read` to inspect access. Crawl, Reddit and YouTube are available on demand. Other providers require opt-in. Denials still apply.

Set `DISCOVERY_WEB_ANSWER_ENABLED=1` or `DISCOVERY_WEB_SEARCH_ENABLED=1`
for cited answers or raw links. The same pattern applies to `AD_LIBRARY`,
`AMAZON` and `SOCIAL`. Explicit false disables a family even for specialists.
Network calls can incur provider costs. Crawl may write local files. Interaction
requires its own capability and approval in the current UI.

## Crawling and runtime limits

Crawls save complete bodies by default, including small pages, and return
exact paths for `crawl_read`. Explicit inline previews are bounded; `save: false`
is the no-write opt-out and forfeits omitted-content recovery. BM25 retains
pre-filter source, including valid empty selections. Optional Trafilatura uses
configured local Python (`CRAWL4AI_TRAFILATURA_PYTHON`, trafilatura>=2,<3) on
remote-rendered HTML and preserves raw HTML; native structure may be lost.

If an acquisition is blocked or bot-challenged, requesting `fallback=true`
allows a retry of the same public URL through DeepSeek Fetch for that single page's Markdown; the output
and manifest identify DeepSeek, and the page must be public.

## Restore a machine

See [global configuration](configs/global/README.md) before restoring settings.

## Sync local Pi and melon-remote

Run `./scripts/pi-sync --check --toolkit-only` after publishing. Verify `--apply --toolkit-only --local-only` first, then `--apply --toolkit-only` for both installations. Omit `--toolkit-only` only for deliberate configuration changes. Review the diff before `--accept-config`. Sync uses the authenticated Dokploy CLI.

## Development

Run `npm ci`, `npm run typecheck`, `npm test` and `npm run build`. See [working agreements](AGENTS.md) for release checks and [architecture](CONTEXT.md) for ownership.

## Melon Data for Node applications

Install `@melonlabs/melon-data` from npm. Supply service configuration at runtime. See the [SDK guide](packages/melon-data/README.md).

## Versioned npm releases

The toolkit and standalone SDK have independent versions and release tags. Check a package’s release status at its registry before updating a consumer pin.

| Tag | Distribution | Installation access |
| --- | --- | --- |
| `v<toolkit-version>` | `@patrick3131/pi-packages` on GitHub Packages | Configure the `@patrick3131` scope for `https://npm.pkg.github.com` and provide an install-time registry credential. |
| `melon-data-v<sdk-version>` | `@melonlabs/melon-data` on npmjs.org | Public downloads. Configure live service access separately. |

## License

MIT.
