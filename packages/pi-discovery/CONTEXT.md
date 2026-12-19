---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-discovery/**
inherits_from: ../../CONTEXT.md
canonical_for: Discovery architecture
---

# Discovery architecture

Pi registers the tools exposed by the [shared policy](../pi-shared/src/research-policy.ts). A saved opt-in authorizes discovery without forcing startup registration.

Provider clients and result decisions live in [Melon Data](../melon-data/src). Pi passes cancellation through, renders compact text and retains full structured records. Batch receipts and session recovery stay with Pi.

A cursor advances a search. A resolved advertiser starts another search. A social scan handle reads stored results. Keep these separate when presenting follow-ups. See [provider examples](REFERENCE.md).
