---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: /**
inherits_from: none
canonical_for: Repository working agreements
---

# Working agreements

## Purpose

Read the nearest AGENTS.md before editing and CONTEXT.md for architecture. Use README.md for installation and operation. Keep inherited rules in one place. Keep AGENTS.md and CONTEXT.md within 75 lines.

## Scope

Keep the root Pi manifest and native extension paths stable. The [package list](README.md#packages) links to each owner.

- `configs/global` - Sanitized machine restore snapshot, reusable custom agent definitions, native MCP preset/write policy, and subagent worktree setup hook (not a published package)

## Boundaries

- Put provider decisions, contracts and evidence in `packages/melon-data/src`. Compare source and packed SDK results with deterministic fixtures.
- Keep host registration, permissions, sessions and rendering in adapters. Both Pi research adapters use `packages/pi-shared/src/research-policy.ts`.
- Preserve explicit denials, opt-ins and saved filters. Exercise startup, preset, reload and child-session behavior when changing exposure.
- Keep credentials, machine state and private research outside the repository. Use mocked services and temporary directories.
- Sync through `scripts/pi-sync` and its temporary disabled Dokploy tasks. Verify terminal logs and cleanup. Never use SSH, sudo or workspace scans for Pi sync.

## Checks

Run from the root with npm workspaces. Use `npm test -w packages/<name>` for focused tests. Crawl uses Jest. Other packages use Node tests.

```sh
npm ci
npm run typecheck
npm run typecheck:configs
npm run test:research
npm test
npm run build
npm run test:melon-data-package
npm pack --dry-run
```

## Release

Verify the Node matrix before tagging. Preserve plain Node imports, declarations, the compatibility subpath and Git installs without dev dependencies. Inspect the package contents and real loader warnings. Ship only compiled code, types, README and license in the public SDK. Keep host peers out of it.

See [release tags](README.md#versioned-npm-releases). Verify an anonymous SDK install before updating consumers. Publish Git updates deliberately because unpinned installations follow the default branch.
