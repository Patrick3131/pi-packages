---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-discovery/**
inherits_from: ../../AGENTS.md
canonical_for: Discovery working agreements
---

# Discovery working agreements

- Keep transport, schemas, defaults, errors, pagination and formatting in [Melon Data](../melon-data/src). Register tools, render results and manage batch receipts here.
- Use the shared research policy. Default to on-demand Reddit and YouTube. Keep other providers opt-in and honor explicit denials.
- Preserve the configured VPN endpoints and SearXNG defaults. Keep MIT attribution to pi-searxng-search. Avoid extra search backends and generic fetch tools.
- Mock network calls. Cover the registered tool and SDK with the same fixtures, including failure, cancellation, continuation, evidence and output limits.

Run `npm test -w packages/pi-discovery` and the workspace typecheck from the root.
