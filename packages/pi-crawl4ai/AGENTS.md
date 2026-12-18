---
owner: repo-maintainers
last_verified: 2026-10-22
applies_to: /**
inherits_from: none
canonical_for: Package-specific working agreements
---

# AGENTS.md

Shared research code lives in [Melon Data](../melon-data/src). Keep only Pi registration, host permissions, sessions and rendering in this adapter. Both Pi adapters use [one exposure policy](../pi-shared/src/research-policy.ts).

## Purpose

This document defines working agreements, conventions, and navigation for the pi-crawl4ai extension.

## Scope

A Pi extension for web crawling using crawl4ai. Egress/proxy is owned by the crawl4ai
server (operator pinning proxy).

## Commands

```bash
npm run build      # Build the extension
npm run dev        # Build with watch mode
npm run typecheck  # Type check
npm run test       # Run tests
npm run test:coverage  # Run tests with coverage
```

## Architecture

```
src/
├── index.ts              # Extension entry point
├── config/               # Configuration loading from env/JSON
└── features/
    └── crawl/
        ├── crawlTool.ts      # Remote crawling + file-first/filter wiring
        ├── crawlReadTool.ts  # Progressive reader for saved pages
        ├── http.ts           # Shared deadline/auth/bounded HTTP
        ├── presentation.ts   # Fixed previews + compact saved-page indexes
        ├── saveOutput.ts     # Complete persistence + sidecars
        ├── bm25.ts           # Shared structural query ranking
        ├── trafilatura.ts    # Optional HTML-stdin Python extraction
        └── types.ts          # TypeScript types
```

## Conventions

### Code Style

- TypeScript strict mode
- `camelCase` for variables/functions
- `PascalCase` for types/interfaces/classes
- `kebab-case` for files

### Environment Variables

All configuration via environment variables or JSON (no hardcoded credentials):

| Variable | Description | Default |
|----------|-------------|---------|
| `CRAWL4AI_BASE_URL` | crawl4ai Docker API URL | `http://localhost:11235` |
| `CRAWL4AI_API_TOKEN` | Bearer token for crawl4ai API | - |
| `CRAWL4AI_TIMEOUT` | Request timeout (ms) | `60000` |
| `CRAWL4AI_MIN_REQUEST_INTERVAL_MS` | Client request pacing | - |
| `CRAWL4AI_OUTPUT_DIR` | Saved crawl root | `./output-crawl4ai` |
| `CRAWL4AI_ACQUISITION_ENABLED` | Use compatible operator /acquire for non-deep pages and PDFs | `false` |
| `CRAWL4AI_INTERACTION_ENABLED` | Enable crawl_interact for compatible operator /execute_js | `false` |
| `CRAWL4AI_TRAFILATURA_PYTHON` | Explicit Python executable with trafilatura>=2,<3 | Unset (optional) |

Do **not** configure client-side proxy credentials. Proxy/egress belongs on the crawl4ai host.

DeepSeek Fetch is an optional Markdown retry for one public URL, explicitly selected with `fallback: true` and authenticated with `deepseekApiKey` or `DEEPSEEK_API_KEY`. Record DeepSeek as the source in output and manifests.

### Adding New Features

1. Create a new folder in `src/features/`
2. Export types from `types.ts`
3. Export tool registration from feature module
4. Import and register in `src/index.ts`
5. Add tests in `<feature>.test.ts`

### Behavior and resources

- Omitted save is file-first, even for small pages; auto returns exact references. save=false opts out; inline previews never truncate saved bodies. Keep fixed 12,000-character body previews, default 6,000-character reads and host byte/line limits. Presentation defaults are not JSON/env configuration; caller preview controls can lower crawl caps.
- Ordinary text uses a declared HTML parser without Python; Markdown defaults raw. Saved acquisitions preserve original rendered HTML and service Markdown. BM25 retains pre-filter source and valid empty selections. Trafilatura belongs only to crawl_read over retained original HTML; extraction is optional, local HTML-stdin only, with no dependency installation or silent fallback. Document native structure losses instead of heuristic repairs.
- Honor CLI, specialist and preset restrictions when refreshing exposure. Keep crawl-status on demand without startup network or subprocess probes.
- Agent resources use package crawl4ai, model inherit and exactly crawl/crawl_read; no bash/subagent grants. Declare pi.subagents.agents in root Git and standalone manifests and include agents in npm files. Provider loading is distinct from discovery: document child extensions/subagentOnlyExtensions guidance, not machine-specific paths or shell fallback.
- Keep shared evidence schemas and raw/source/view identity in the acquisition core. Selector/schema extraction and browser interaction belong to the explicit remote capability adapter; never add client browser/proxy fallback, prompt templates or custom UI.

### Testing

- Tests colocated with source: `src/**/*.test.ts`
- Mock external dependencies (fetch, APIs)
- Use `global.mockFetch()` helper for fetch mocking
- Run tests before committing
- Run npm pack dry-run and actual installed pi-subagents discovery checks after resource changes; inspect model inheritance and the strict tool allowlist. Do not launch children without operator authorization.
- Real API proof must not use a plain HTTPS fallback. Deep support requires deployment proof; the operator discovery-services adapter verified on its 0.9.5 image supports bounded non-streaming traversal without relaxing ordinary UNTRUSTED or SSRF/egress gates. Other deployments require their own runtime proof. HTTP abort is not proof of remote browser cancellation.

## Change Policy

- Update this file when package conventions change
- Keep CONTEXT.md architecture in sync with major structural changes

Host imports use `@earendil-works/pi-coding-agent` and `typebox`; both are host-provided peers, never runtime dependencies.

Harness-neutral execution/read cores must not import Coding Agent or TUI runtime. Keep host tool schemas/registration in the existing adapters; the root Melon Data export reuses the cores. Fixed delivery caps remain 50 KiB/2000 lines.

Keep crawl and crawl_read discoverable together. Only saved results advertise a manifest follow-up. Keep unsupported interaction registered but hidden for strict child allowlists.

Treat project true as provider permission only. With a native loader, discard legacy research pins and retain branch loads from successful tool searches.
The global web researcher calls crawl_interact directly without approval or a tool budget. Preserve interactive confirmation in other sessions. Keep both research policies identical.

Read `researchTools.optIn` only from optional host `getSettings()`. Keep
both research policies byte-identical. Hard configuration denial stays first. Settings grants never preload
schemas or grant children tools. Host arrays replace, not concatenate; document
`[]` clearing and malformed-list typo risks. Environment defaults, project
`/tools enable`, and settings opt-in are alternatives, never ways around denials.
