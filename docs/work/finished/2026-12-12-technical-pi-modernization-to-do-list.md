---
status: done
type: technical
owner: engineering
last_reviewed: 2026-12-12
canonical_ref: none
---

# Implementation checklist

[Spec](2026-12-12-technical-pi-modernization.md) · [Tests](2026-12-12-technical-pi-modernization-test.md)

## Path slices

| Slice | Observable outcome | Owns (exclusive paths) | Depends on | Unblocked by | Local check |
|---|---|---|---|---|---|
| A Integration | Reproducible host, packed installs and CI | root manifests/lock, workspace manifests, scripts/, .github/, src/, packages/melon-data/, root docs and this triplet | existing SDK work | clean coordinated baseline | pack, audit, CI |
| B Toolkit | Reversible activation and truthful UI | packages/pi-toolkit/ except manifests | A | host contract | toolkit tests |
| C Discovery | Ranked, composable research tools | packages/pi-discovery/ except manifests | A, B | exposure contract and Reddit work reconciled | discovery tests |
| D Crawl | Discoverable fetch/read pair | packages/pi-crawl4ai/ except manifests | A, B | exposure contract | crawl tests |
| E Policy | Safe defaults, restores and agent profiles | configs/global/ | B | permission matrix | config tests |
| F Consumers | Indirect-aware workflows | packages/pi-delegation/, packages/pi-work/, packages/pi-recap/ except manifests | B | capability contract | workspace tests |

A owns shared dependency changes, cross-package fixtures and integration evidence. B owns policy semantics; do not make separately installable extensions import toolkit runtime code. One writer per path; integrate only after dependencies pass. No delegation required.

## 0. Baseline and change control

- [x] Record git state, CLI/SDK/installed source versions, effective tool catalog, CLI selections, project overrides, active presets, agents, MCP settings and global snapshot differences without credentials. Coordinate with in-flight SDK/Reddit changes; use an isolated clean checkout.
- [x] Capture actual startup declaration bytes, guidelines, model input tokens where observable, search results and workflow timings before changes. Save deterministic sanitized fixtures and native ranking baseline. Define legacy/direct rollback profile.

## 1. Packaging, security and host parity

- [x] Reproduce missing parse5 outside workspace. Declare required shipped runtime dependencies at root or bundle appropriately. Inspect every shipped extension import, resource, scaffold and agent. Extend scripts/test-melon-data-package.mjs or separate host smoke; preserve Git prepare without dev tools, toolkit subpath and plain SDK export parity.
- [x] Align Pi AI, Coding Agent and TUI pins to verified runtime (audit: 1.10.0); review changelog, peers and minimum supported versions. Retain host peers at workspace scope. Validate TypeBox and Node engine compatibility.
- [x] Trace npm audit paths for Pi/MCP, cross-spawn, minimatch, protobufjs/utf8, undici, ws and dev tooling. Refresh compatible lock entries and rerun audits; document remaining paths, exposure, owner and review date. No forced major fixes.
- [x] Refresh compatible TypeBox, tsx, ts-jest, esbuild and Node types. Evaluate TypeScript, Jest/ts-jest, tsup, parse5 and Node types major upgrades separately against supported Node versions, ESM, declarations and fixtures; record adopted or deferred decisions.
- [x] Add PR CI independent of publishing and automated dependency monitoring. Run fast checks early, packed installs and integrated checks before merge; keep toolkit and SDK release tags and registry checks separate.

## 2. Exposure and permissions before migration

- [x] Inventory each env flag, missing provider, conditional registration, explicit project false/true, stale saved roster, preset, CLI and agent allowlist. Write the precedence matrix and a dry-run migration report. Back up files; do not silently rewrite user preferences. Distinguish pin, on demand and deny; ask before reinterpreting ambiguous flags.
- [x] Enforce hard disables at registration or via hidden exposure and authorized execution checks. Confirm nested tool_call enforcement, noninteractive denial and branch/reset behavior. Preserve MCP policy; classify local file writes, paid/network reads and browser interactions independently. Never trust annotations as authorization.
- [x] Share project override resolution across tools, presets and inline actions. Validate restrictive selections before changing model, thinking, tools or preset state. Reject unknown/all-invalid requests safely. Restore pre-preset branch state plus sparse overrides, including loaded tools. Honor CLI constraints, delegated sessions, late registration and reload.
- [x] Document direct-only fallback, SDK loader factories and explicit specialist pins. Review optional MCP exposure and global plan/implement presets for loader access, current subagent names and preferred search tools.

## 3. Metadata and native discovery

- [x] Add a parameterized native ranking harness before edits. Keep stable names. Add compact namespaces (crawl, web, youtube, reddit, amazon, social, ad_library); verify aliases, instructions and namespace-induced cross-matches. Avoid redundant capability lists if Pi already advertises namespaces.
- [x] Rewrite descriptions using the intent map below. Audit searchable parameter text too. Move examples, retry rules, pagination, cost, provider caveats and error details to the appropriate parameter, guidance or result layer without losing evidence, attribution, cancellation or safety constraints.
- [x] Add accurate readOnlyHint, destructiveHint, idempotentHint and openWorldHint where justified. Align outputSchema and structuredContent across success, partial and error results, prioritizing crawl. Keep bounded summaries, saved paths, existing details and SDK evidence types; avoid exporting full artifacts into context.
- [x] Pilot crawl and crawl_read together. Include the exact saved manifest/path, next action and conditional search hint on saved results only. Keep crawl_interact separately opted in. Verify codemode can compose fetch/read without needless direct loading.
- [x] Add concise guidance for precise tool_search queries: exact name limit 1, exploratory limit 2–3, broaden on miss. Keep native default unchanged. Verify how the model learns the capability families with search alone vs codemode.
- [x] Roll out deferred defaults by family behind a reversible profile after pilot gates. Test explicit direct overrides and no-loader fallback. Confirm inactive opt-ins do not become globally reachable.

### Intent map: all 17 definitions

| Tool | Distinctive search language and boundaries |
|---|---|
| crawl | fetch URL, scrape website, browser-rendered HTML, Markdown, recursive crawl |
| crawl_read | read saved page, search manifest, extract article text, chunks, no refetch |
| crawl_interact | dynamic page interaction; list only supported actions |
| web_answer | research questions, verify facts, find sources, synthesized citations |
| web_search_searxng | raw web search, links, search engine results |
| reddit | communities, subreddits, discussions, threads, comments, opinions |
| youtube_search | find videos by topic or keyword |
| youtube_transcript | subtitles, closed captions, spoken text, timestamped segments |
| youtube_video | metadata, release time, views, likes, description |
| youtube_channel | creators, handles, subscribers, recent uploads |
| amazon_search | product keyword, category, newest vs relevance |
| amazon_product | ASIN details, price, seller, ratings, availability evidence |
| amazon_new_releases | new releases rankings by department, not proof of launch |
| social_profile | Instagram/TikTok creator bio, followers, links |
| social_profile_posts | creator post sample, content and engagement metrics, not chronological |
| social_post | individual post, video or carousel by URL, caption and counts |
| ad_library | competitor ads, Facebook/Instagram via Meta, LinkedIn, Google; supported filters only |

## 4. Operator experience and consumers

- [x] Group /tools by directly declared, on demand, loaded, disabled/unavailable with namespace, source and reason. Retain list/dump/save behavior; no fake off switches. Add search (non-activating), explain and stats including estimated schema costs using native metadata.
- [x] Extend /overview with runtime, installed toolkit/extension versions, source, revision and drift. Optional explicit update check only; no startup network calls. Distinguish unavailable data from up-to-date.
- [x] Verify pi-delegation recognizes permitted indirect capabilities without granting authority. Review pi-work skills/scaffold, crawl/extract/scrape and global web-researcher allowlists, inline actions and pi-recap host compatibility. Preserve specialist direct workflows and avoid duplicating global prompt rules.
- [x] Reconcile snapshot/local +agent_browser intent, obsolete keepalive exclusion and stale tool names; validate restore and migration scripts. Update root and affected package AGENTS.md, CONTEXT.md, README, env examples, onboarding, search and rollback examples.

## 5. Integrate and release

- [x] Run all gates and record outcomes. Compare profile costs, accuracy and latency; investigate regressions before enabling defaults. Classify exceptions explicitly.
- [x] After approval, release through established channels, update installed Git package via pi update --extensions and reload/restart as appropriate. Verify installed revision, profiles and fresh/resumed sessions. Use approved pi-sync only if requested for remote; verify terminal status and completion logs.
- [x] Document rollback and verify migration backups and the direct fallback. Archive the triplet with the measured results. The rollout used a forward fix for the SDK dependency.

See [release evidence](2026-12-12-technical-pi-modernization-test.md#results-on-2026-12-12) for the automated coverage, measurements and limitations.
