---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-crawl4ai/**
inherits_from: ../../CONTEXT.md
canonical_for: Crawl architecture
---

# Crawl architecture

The extension adapts a remote browser service to Pi. Shared [policy](../pi-shared/src/research-policy.ts) determines availability. The operator owns network egress, browser capabilities and server limits.

## Evidence lifecycle

Acquisition stores a session manifest and page artifacts. The manifest ties requests and page outcomes to exact paths. Reads use saved revisions so a follow-up can recover evidence without fetching again. Inline previews are bounded. Filtering preserves original evidence.

Interaction and public-page fallback are separate capabilities. Aborting the HTTP request may leave remote browser work running. Retention protects the newly returned session during its save pass. See [configuration and limits](REFERENCE.md).
