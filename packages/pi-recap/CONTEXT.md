---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-recap/**
inherits_from: ../../CONTEXT.md
canonical_for: Session recap architecture
---

# Session recap architecture

Pi session history is the source of truth. The exporter pairs user messages with replies, renders local HTML or text and can cache optional model summaries. Rendering must escape untrusted transcript content. User-facing exports exclude internal messages.

Automatic summarization may send content to the configured model and incur costs. Keep it separate from manual exports. Generated files and cached summaries have a separate lifecycle from Pi sessions. See [settings](README.md#configuration).
