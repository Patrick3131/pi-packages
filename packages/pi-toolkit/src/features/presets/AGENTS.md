---
owner: repo-maintainers
last_verified: 2026-08-13
applies_to: packages/pi-toolkit/src/features/presets/**
inherits_from: ../../../AGENTS.md
canonical_for: pi-presets package conventions
---

# pi-presets — AGENTS.md

## Purpose

Global `/preset` engine. Named job tool sets stay in JSON files, not in this package.

## Scope

- `src/config.ts` — parse/merge/load
- `index.ts` — Pi extension UI and apply/restore
- `test/` — merge and parse tests

## Rules

- Keep the package project-agnostic. No Melon Labs names, no provider-specific tool lists.
- Project preset names replace the whole global object; do not field-merge.
- `tools` replaces the active set. Unknown names reject the entire selection.
- Do not add a recipe registry or install tools from a preset.

## Commands

```bash
npm test --workspace=packages/pi-toolkit
npm run typecheck --workspace=packages/pi-toolkit
```

A failed startup restriction blocks tools. Clearing restores the original branch selection including loaded names, then overlays valid sparse preferences where permitted. Allowing a native loader delegates access to permitted indirect tools.

With a loader, drop stale deferred pins from presets and restored snapshots. Keep actual tool_search loads on the current branch.
