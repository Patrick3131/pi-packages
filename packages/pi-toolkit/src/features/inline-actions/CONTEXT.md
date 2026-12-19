---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-toolkit/src/features/inline-actions/**
inherits_from: ../../../CONTEXT.md
canonical_for: Inline actions architecture
---

# Inline actions architecture

The input hook separates directives from prose before model execution. Autocomplete wraps the previous provider to coexist with skill mentions. The colon distinguishes settings from a loaded skill. Presets share a registry so the entry points remain independently selectable.
