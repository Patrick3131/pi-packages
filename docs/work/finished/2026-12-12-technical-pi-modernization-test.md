---
status: done
type: technical
owner: engineering
last_reviewed: 2026-12-12
canonical_ref: none
---

# Validation and rollout gates

[Spec](2026-12-12-technical-pi-modernization.md) · [Tasks](2026-12-12-technical-pi-modernization-to-do-list.md)

Completed using mock providers and temporary projects. The results and remaining limitations are below.

| Production risk | Cheapest sufficient proof | Gate |
|---|---|---|
| Workspace hoisting masks missing dependencies | Fresh tarballs installed outside workspace with no ancestor node_modules; load every manifest entry with supported host, inspect resources; independent plain Node SDK and Git prepare smoke | parse5 resolves; no Pi/TUI needed for SDK; no missing files or duplicate registrations |
| Wrong tool selected or unrelated tools loaded | Table-driven native Pi tool_search with real registrations, reset active set per query; include conditional interaction fixture and competing tools | Every permitted exact name first with limit 1; canonical intent first and agreed synonyms top 3 for each intent-map row. Record default-eight spillover separately |
| Unavailable or overexposed research after activation | Real Pi session with native search/codemode factories, fake model/provider, search-only, codemode-only, both and neither | Only requested matches declared next call; nested-only calls need no direct schema; branch persistence across tree/resume/fork/reload, no sibling leakage; fallback honors allowlists |
| Deny bypass or unexpected writes | Parameterized policy tests of direct, searched, nested, stale restored and noninteractive calls; count fake network, browser and disk operations | No forbidden side effects. Include disabled env, project deny, interaction off, restrictive plan, MCP write refusal and untrusted hints |
| Preset restoration drops tools or fails open | Toolkit state tests for sparse true/false, missing or malformed file, late registration, loaded tools, preset switching, inline actions, CLI and delegated sessions | Original allowed set plus valid overrides restored; failed restrictive apply is atomic and reported, no stale success state |
| Result contract breaks evidence or context bounds | Existing provider fixtures validated against output schemas and SDK contracts, including partial/error/abort | Bounded content and typed results; saved crawl paths usable, save=false no false hint, preserved continuation/citations, no extra fetch |
| UI or migration misrepresents access | Extend picker/overview and restore fixtures with mixed exposure, unavailable and stale names | Inspection does not activate or write; save/restore idempotent, backups reversible, no secret disclosure or implicit enablement |
| Silent context or latency regression | Deterministic serialized UTF-8 declaration budget in CI; matched model trials separately | No unpinned specialist direct schemas; target ≥80% fewer initial research bytes vs real current profile. Report full prompt delta, successful completion and added calls |

## Search and workflow trials

- Freeze regression queries before rewriting: scrape website, fetch URL, crawl website, read saved crawl, extract article text, youtube captions/subtitles/transcript, Facebook ads, competitor ads, Instagram followers, TikTok engagement, Reddit discussions, Amazon newest products, Amazon product price, search engine results, web research, find sources. Add missing canonical intents from checklist. Define acceptable sets for ambiguous queries before scoring; don't tune to one phrasing.
- Run same host/model/settings, fresh branch per task, compare legacy and proposed profiles. Include coding only, general web answer vs raw links, known URL → crawl → read manifest → cite, saved-page follow-up, YouTube search → transcript, mixed-provider codemode, specialist agents and denied interaction. Include a second call on the same branch.
- Record cold/warm schema bytes, prompt tokens if available, loaded names, rank, unrelated declarations, model turns, tool calls, time to first useful result and completion. Repeat representative trials (at least three per profile). Distinguish synthetic rankings from actual model routing. No silent loss of critical workflow completion; review latency and budget misses before promotion.

## Commands and release evidence

Run in a clean checkout with pinned dependencies; use supported minimum Node and release Node. Compare supported Pi floor and target host where applicable.

~~~sh
npm ci
npm run typecheck
npm run typecheck:configs
npm run test:research
npm test
npm run build
npm run build:melon-data
npm run test:melon-data-package
npm pack --dry-run
npm audit --omit=dev
npm audit
npm outdated --workspaces --include-workspace-root
~~~

Add packed-host, ranking and budget checks to CI as implemented. npm test already runs config tests. Treat outdated output as inventory, not automatic major upgrades. Block unexplained high/critical findings; verify actual affected dependency paths and require documented exceptions with expiry.

Record versions, revisions, baseline vs candidate table, failed cases, fixes, remaining advisories, rollout decision and rollback drill here. After approved installation, smoke-test local restore and installed revision, not just the workspace.

## Exclusions

No live provider calls, real publishing, credentialed installs, remote mutations or model latency thresholds in routine PR CI. No duplicate ranking implementation, exact prose snapshots, brittle full ordering of irrelevant matches or repeat tests for compiler-only changes. No automated test needed for the planning documents themselves.

## Results on 2026-12-12

The source baseline was production 2ac76a2, tested in isolation from ongoing SDK and Reddit edits. The installed Git revision was f7b8876. Pi 1.10.0, Node 24.22.3 and a fresh temporary project with no preset or project pins were used for the comparison. The general profile enabled native tool search and codemode. The local browser modifier stays machine-specific. The existing project pins for crawl, saved reads and both web tools stay in place. Plan excludes the loaders, implement includes them, and background web research excludes browser interaction. Optional MCP servers retain their settings. The policy requires a local read allowlist plus a positive hint for non-resource reads.

| Fresh general profile | Baseline | Deferred |
|---|---:|---:|
| Declared research tools | 7 | 0 |
| Research declaration bytes | 17,350 | 0 |
| All declaration bytes | 22,352 | 5,001 |
| Initial system prompt bytes | 6,233 | 2,805 |

Values use serialized names, descriptions and parameters, measured in UTF-8. Initial system prompt size precedes per-request extension guidance. Research declarations fell 100%. The default-eight search for crawl_read still declares four tools including ad_library. Exact limit 1 avoids this spillover. All 17 exact names and canonical queries ranked first and every secondary query was in the top three. Pi 1.4.0 selected the wrong exact result for crawl, amazon_product and social_post. The supported minimum is 1.10.0.

| Three scripted trials with web providers enabled | Direct | Deferred |
|---|---:|---:|
| Completed workflows | 3/3 | 3/3 |
| Cold → warm research bytes | 17,167 → 17,167 | 0 → 8,470 |
| Cold → warm prompt bytes | 7,103 → 7,103 | 3,095 → 5,139 |
| Model turns / tool calls / provider calls per trial | 6 / 4 / 3 | 10 / 8 / 3 |
| First mock dispatch, ms | 3, 3, 3 | 2, 2, 2 |
| Completion, ms | 25, 19, 18 | 18, 20, 17 |

A real AgentSession with a scripted stream and fake providers ran a cited answer, raw search, crawl and saved-page follow-up. The four extra searches explain the extra turns. No additional requests reached providers. Keep direct specialist pins for repeated use. Separate cases covered mixed-provider codemode, YouTube, fresh and restored selections, resume, tree switches, fork, reload, malformed preferences, restrictive presets and refused interaction. Live model selection accuracy, provider latency, billed tokens and real network success remain unmeasured.

### Gates and exceptions

- Clean npm ci, workspace and config type checks, build, build:melon-data, dry pack, 797 workspace/config tests (11 skipped), 9 research tests and 11 sync tests passed. Node 22.19.0 and 24 CI runs cover the supported host. Tests use actual Pi factories. The packed host loads ten extension entries, checks duplicate registrations, scaffolds and specialist agents. Both plain SDK and toolkit entry points load without the Pi host.
- The initial packed root failed to resolve parse5. A joint SDK and toolkit install subsequently masked the SDK's own missing dependency in 0.2.1. The corrected patch declares it in both manifests and installs the SDK by itself in a separate directory. npm 10 sometimes writes build output to the JSON pack stream, so the test inspects the isolated package directory. The SDK now exposes the Reddit, YouTube and individual ad search APIs required by consumers.
- npm audit fell from 34 findings to 22 (19 moderate, 3 low), with 2 low under --omit=dev. No remaining high or critical finding. The Pi dependency graph includes minimatch (GHSA-3924-r96c-gp9w). Development findings include esbuild's Windows dev server (GHSA-g7r4-m6w7-qqqr) and glob's ignore handling via Jest (GHSA-c6wh-w8c3-cv3g). These are outside the standalone runtime. Repository maintainers will revisit by 2027-01-12. Avoid forced host downgrades.
- Reviewed npm outdated across workspaces. Keep TypeScript 5.9, Jest 29 with ts-jest, tsup 8, parse5 7 and Node 24 types pending separate compiler, Jest transform, emitted declaration, ESM and minimum Node compatibility checks. Weekly dependency proposals run through PR CI.
- Migration fixtures verified backups, repeat application and restoration. Direct fallback and denial checks passed. For a regression use the documented direct profile, restore the target's backup and pin its prior working revision. Restart and recheck blocked calls before resuming.
- Released from 60b1141. Both targets ran Pi 1.10.0 and installed that Git revision through pi-sync. Dokploy returned terminal success and the matching completion marker. Temporary tasks were removed. The shared configuration matched on both targets. Five additional checks against installed sources passed, including branch persistence, saved reads, specialist selection and denied execution. Start new agents after the remote runtime upgrade.
- Toolkit 0.7.1 passed [registry verification](https://github.com/Patrick3131/pi-packages/actions/runs/48975327538) and [both Node CI jobs](https://github.com/Patrick3131/pi-packages/actions/runs/48975327976). The [SDK release](https://github.com/Patrick3131/pi-packages/actions/runs/48975327610) uses npm trusted publishing. npm lists 0.2.2 as latest. Use the corrected versions for fresh installs.
- Melon Labs migrated six imports and pinned 0.7.1. The affected quality gate passed. The local Melon Agents provider suite passed 19 tests. Studio passed three tests including the research specialist and skipped its optional PhotoCraft case. Both type checks passed against the isolated 0.2.2 build. Four local Git package caches resolved 0.7.1. Existing project preferences remain untouched, including two legacy ad selectors whose replacement would grant broader access.
