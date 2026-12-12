---
owner: repo-maintainers
last_verified: 2026-11-17
applies_to: /**
inherits_from: none
canonical_for: Repo-wide working agreements and navigation
---

# AGENTS.md

## Purpose

Root guidance for the pi-packages monorepo. Contains Pi extensions distributed through the repository Git package.

## Scope

- `packages/melon-data` - Public Node SDK built from the same client entry as the toolkit
- `packages/pi-crawl4ai` - Web crawling extension with crawl4ai
- `packages/pi-work` - Docs-as-work skills, scaffold, and `/work` wizard
- `packages/pi-delegation` - Capability-gated delegation instructions
- `packages/pi-toolkit` - Everyday utilities: `/tools` (picker, compact roster, optional startup listing), `/preset`, `$skill` mentions, inline `$` actions, and `/overview` (separate feature entry points)
- `packages/pi-recap` - Session recap HTML: user questions with short, expandable answers (`/recap`, `/user-messages`)
- `packages/pi-discovery` - Search, Luna `web_answer`, Ad Library, social, Reddit research, YouTube and Amazon search/channel/transcript/product tools (YouTube on by default; others opt-in)
- `paseo-melon/` - Paseo workspace panel for Melon worktrees and previews (installed with `paseo plugin add`)
- `configs/global` - Sanitized machine restore snapshot, reusable custom agent definitions, native MCP preset/write policy, and subagent worktree setup hook (not a published package)
- `scripts/pi-sync` - Explicit published-package/shared-config sync to local global Pi and melon-remote's Pi/Paseo service via temporary disabled Dokploy API tasks; verify terminal status and completion logs, never scan/clean workspaces or use SSH/sudo
- Future extensions added to `packages/`

## Commands

```bash
# Install all dependencies
npm install

# Build all packages
npm run build

# Type check all packages
npm run typecheck

# Run all tests
npm run test

# Test the restore-snapshot hook (configs/global, not a workspace)
npm run test:configs

# Run tests with coverage
npm run test:coverage

# Build single package
npm run build --workspace=packages/pi-crawl4ai

# Test single package
npm run test --workspace=packages/pi-crawl4ai
```

## Package Structure

Each package in `packages/` should follow this structure:

```
packages/<name>/
├── src/
│   ├── index.ts           # Entry point
│   ├── config.ts          # Configuration (if needed)
│   └── features/          # Feature modules
│       └── <feature>/
│           ├── <feature>Tool.ts
│           └── types.ts
├── package.json
├── tsconfig.json
├── AGENTS.md              # Package-specific conventions
├── CONTEXT.md             # Package architecture
└── README.md              # User documentation
```

## Conventions

### Naming

- Package names: `pi-<feature>` (e.g., `pi-crawl4ai`, `pi-screenshot`)
- Folder names: Same as package name without scope

### Code Style

- TypeScript strict mode
- `camelCase` for variables/functions
- `PascalCase` for types/interfaces/classes
- `kebab-case` for files

### Environment Variables

- All config via environment variables
- No hardcoded credentials
- Document in package `.env.example`

### Testing

- Colocate tests with implementation: `*.test.ts`
- Use Jest with ts-jest for crawl4ai; other workspaces use Node tests with tsx.
- Root `npm test` runs every workspace plus the restore-snapshot tests.
- Mock external services (APIs, fetch)
- Run tests before committing: `npm run test`
- Aim for meaningful coverage on core logic

### Releasing the Git package

1. Run tests: `npm run test --workspace=packages/<name>`
2. Build: `npm run build --workspace=packages/<name>`
3. Push the changes to the repository
4. Optionally create a Git tag for a pinned install

## Adding a New Package

1. Create folder in `packages/<name>/`
2. Copy structure from existing package
3. Update `package.json` with new name
4. Add to this file's Scope section

## Change Policy

- Update root `AGENTS.md` for repo-wide changes
- Update package `AGENTS.md` for package-specific changes
- Update root `README.md` when adding/removing packages

## References

- Pi extension docs: https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/extensions.md

## Melon Data packaging

The standalone SDK and the toolkit's `./melon-data` subpath share one client implementation. Preserve the client functions, types, evidence schemas and Pi tool names. Consumers inject provider configuration, working directories and cancellation. Build the client with `npm run build:melon-data`. The Git dependency prepare hook must still succeed when dev dependencies are omitted and the build tool is absent.

Keep extension host peers in the Pi workspace manifests. Declare `typebox` as a `*` peer on the root Pi package as well. Test the packed package through Pi’s package loader and check warnings alongside errors. The root toolkit and SDK must support plain Node consumers without a Coding Agent or TUI runtime. Ship the work scaffold and extension resources in the toolkit. Limit the standalone public SDK to its compiled client, declarations, license and user documentation.

Release the root toolkit to GitHub Packages with a `v<toolkit-version>` tag and the SDK to npmjs.org with a separate `melon-data-v<sdk-version>` tag. Use the root README for install, registry access and migration instructions.

Run `npm run test:research` and `npm run test:melon-data-package` before tagging. Keep Pi 1.10 host pins aligned and the standalone research policy copies identical. Use the paired evidence in docs/work for ranking and declaration budgets.

With native loaders, saved research settings authorize discovery only. Test stale project, preset and transcript declarations on the real host before releasing changes to exposure.
