---
owner: repo-maintainers
last_verified: 2026-11-17
applies_to: /**
inherits_from: none
canonical_for: System architecture and package relationships
---

# CONTEXT.md

## System Overview

pi-packages is a monorepo of Pi extensions distributed through one repository Git package. Extension workspaces register tools and capabilities for the Pi coding agent. The melon-data workspace packages the Node client. The Paseo plugin is installed separately with `paseo plugin add`.

## Architecture

```
pi-packages/
├── packages/
│   ├── melon-data/        # Standalone SDK packaging
│   ├── pi-crawl4ai/       # Remote crawling, crawl_read sessions, research cores
│   ├── pi-work/           # Docs-as-work skills, scaffold, /work wizard
│   ├── pi-delegation/     # Standing delegation policy prompt
│   ├── pi-toolkit/        # /tools, /preset, $ mentions + actions, /overview (5 entry points)
│   ├── pi-recap/          # Session recap HTML (/recap, /user-messages)
│   ├── pi-discovery/      # Search, web_answer, ads, social, YouTube, Amazon, Reddit
│   └── [future packages]/
├── paseo-melon/           # Paseo workspace panel for Melon worktrees and previews
├── configs/global/        # Restore snapshot, native MCP call policy, worktree hook
├── scripts/               # pi-sync deployment, SDK preparation, capability smoke
├── package.json           # Workspace root
├── AGENTS.md              # Working agreements
└── CONTEXT.md             # This file
```

## Package Topology

Pi loads every extension from the one Git package (or the versioned npm release
`@patrick3131/pi-packages` for research consumers). Each toolkit feature is an
independently filterable entry point in the Git package manifest; crawl and
discovery register tool providers; delegation and work contribute prompts and
skills. No package imports another package's runtime code.

## Shared Patterns

- Configuration comes from environment variables (plus first-match JSON files
  where a package documents them); no hardcoded credentials; document keys in
  `.env.example`.
- Each package is a workspace with its own `package.json`, `tsconfig.json`,
  tests colocated as `*.test.ts`, and its own README/AGENTS/CONTEXT.
- Errors throw meaningful messages for Pi to surface; silent fallbacks are
  avoided by policy.

The repository root is the canonical Pi package source. Install it with
`git:github.com/Patrick3131/pi-packages`; use package filters when only one
extension should be loaded.

## Git Package Release Flow

1. Develop in `packages/<name>/`
2. Test: `npm run test --workspace=packages/<name>`
3. Bump the root version, commit, and push the repository; optionally create a
   Git tag for pinned installs

## Canonical Deep Context

- pi-crawl4ai: `packages/pi-crawl4ai/CONTEXT.md`
- pi-work: `packages/pi-work/CONTEXT.md`
- pi-discovery: `packages/pi-discovery/CONTEXT.md`
- pi-toolkit: `packages/pi-toolkit/CONTEXT.md`
- Future packages: `packages/<name>/CONTEXT.md`

## Melon Data clients

The standalone SDK (`@melonlabs/melon-data`) and toolkit subpath (`@patrick3131/pi-packages/melon-data`, or `pi-packages/melon-data` for the Git alias) expose the same Node ESM client and TypeScript declarations. Pi tool adapters share the discovery and crawl cores. Applications supply service access, cancellation and a private working directory where required. Installing the standalone SDK on public npm is independent of GitHub Packages authentication. See the [release and migration guide](README.md#melon-data-for-node-applications).

Pi 1.10 owns native loaders and branch history. Research extensions register independently and enforce hard denies at execution. The toolkit manages sparse project defaults, reversible presets and inspection. The root ships parse5 for crawl source. Node clients only import the compiled Melon Data entry.
