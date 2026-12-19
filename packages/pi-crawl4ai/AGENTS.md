---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-crawl4ai/**
inherits_from: ../../AGENTS.md
canonical_for: Crawl working agreements
---

# Crawl working agreements

- Register Pi tools and roles here. Keep clients, validation, extraction, artifact formats and recovery in [Melon Data](../melon-data/src).
- Preserve explicit denials, interaction approval, child allowlists, cancellation and server egress controls. Never log tokens or infer permission from a successful health check.
- Keep file-first saves, bounded summaries, source evidence, stable IDs and exact read paths. Preserve raw content through filtering. Cleanup may touch only completed sessions owned by this package.
- Cover changes with Jest fixtures. Test blocked sources, path containment, stale manifests, partial reads and cancellation. Avoid live calls in unit tests.

Run `npm test -w packages/pi-crawl4ai` and the workspace typecheck from the root.
