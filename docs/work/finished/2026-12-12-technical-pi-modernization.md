---
status: done
type: technical
owner: engineering
last_reviewed: 2026-12-12
canonical_ref: none
---

# Pi modernization: discovery, reliability and release readiness

[Implementation checklist](2026-12-12-technical-pi-modernization-to-do-list.md) · [Validation and rollout gates](2026-12-12-technical-pi-modernization-test.md)

## Outcome

Everyday coding starts without specialized research schemas. When asked to research, Pi can find and use the right capability, including the complete crawl → saved content workflow. Explicitly disabled integrations stay unreachable. Preserve direct access for specialist agents, tool names, CLI selection, project preferences, evidence contracts and standalone Node consumers.

## Baseline before implementation

- Audit snapshot: CLI 1.10.0 vs repository Pi pins 1.3.0. Global Git install f7b8876 (toolkit 0.4.1, Discovery 0.15.0) was 12 commits behind 2ac76a2 (0.6.0, 0.16.2). Local settings included +agent_browser absent from restore snapshot. Existing uncommitted Reddit/SDK work is not part of this migration.
- Both settings enable native tool_search and codemode. First-party registrations default to direct; defaultActive false does not imply searchable. 16 registered definitions measured, plus conditional crawl_interact. All 16 together were ~35k schema characters, not actual prompt tokens. Compare to the real active baseline, not the maximum.
- Simulated deferred catalog with Pi 1.10 native search: “scrape website” missed crawl, “fetch URL” ranked it third, “youtube subtitles” missed the top three. Exact crawl_read matched seven tools at default limit eight. Matches stay declared on the branch. These are ranking results, not measured model behavior.
- Toolkit startup overlays project preferences; preset clear replaces the set. All-invalid preset tools can leave prior abilities active. MCP policy covers MCP calls, not arbitrary package tools.
- Tests and typechecks passed against repository pins. Clean root tarball failed to resolve parse5 from crawl source. Audit reported 34 findings, 8 with --omit=dev (4 critical, 2 high); distinguish host/workspace paths from shipped SDK exposure.

## Decisions and scope

1. Use Pi's built-in search, BM25 ranking, namespaces, loadout and codemode. Do not fork the ranker or add a competing loader. Keep coding tools directly available and native orchestrators under host control. Keep ffgrep/fffind preferred with built-in fallbacks. Review optional MCP exposure per server, not a blanket change.
2. Default all **permitted** research families to deferred in discovery-enabled general sessions, including crawl, crawl_read and both web tools. Interaction stays separately gated. Preserve explicit direct pins and specialist allowlists. Where neither loader is available (including standalone SDK sessions), retain documented legacy direct defaults for permitted tools or provide an explicit direct profile; never auto-enable a loader inside a restricted preset.
3. Distinguish availability, exposure, current declaration and authorization. Resolve hard denies and capability prerequisites first, then explicit session/CLI or specialist selection, preset, project overrides, defaults. A denied capability cannot be re-enabled by search, codemode, stale settings or restore. Don't interpret every old inactive default as consent to indirect access. Use an opt-in migration for ambiguous states; preserve previous behavior until resolved.
4. Keep critical restrictions at execution boundaries. Expose concise intent and synonyms in descriptions, invocation details in parameters, guidance in prompt guidelines and namespace instructions, structured outputs for composition. Keep essential limits visible at the point of use. No SDK breaking change or new Pi/TUI runtime dependency in Node clients.
5. Roll out by reversible changes: baseline → packaging and host fixes → policy and metadata → pilot → wider rollout. Do not change global installs, sync remote systems, publish, or overwrite unrelated work as part of planning.

## Acceptance criteria

- Clean packed toolkit loads every extension and the SDK remains independently consumable. Host parity, audit disposition and CI gates documented.
- Search tests meet the companion thresholds. A general session starts with no unpinned research schemas; target ≥80% fewer initial first-party research declaration bytes vs the measured current profile. Report overall prompt cost, discovery overhead and completion separately.
- Crawl-only and crawl-then-read, research and specialist workflows succeed. No blocked operation executes through direct, nested or restored calls. Preset changes are reversible, including sparse overrides.
- Operators can tell what is available, how to reach it, why it is blocked and which version is running. Documentation, restore snapshot and rollout evidence match the released behavior.

## Final decisions

Support Pi 1.10.0 and newer. Keep the local browser configuration. The 0.7.3 cutover supersedes direct project pins. General sessions use native discovery even with old settings and restored declarations.
Keep optional providers opt-in and require interactive confirmation for browser
actions. Preserve the existing standalone clients and expose the additional
YouTube and Reddit operations used by Studio. The shared implementation comes
from the isolated production baseline. Uncommitted local refactoring remains
outside the release.

## Validation

Use the linked test plan. Record decisions and measured results there as work lands; move durable rules into package CONTEXT.md and operator docs.
