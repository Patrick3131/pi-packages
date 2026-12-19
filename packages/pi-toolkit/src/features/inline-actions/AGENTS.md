---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-toolkit/src/features/inline-actions/**
inherits_from: ../../../AGENTS.md
canonical_for: Inline actions working agreements
---

# Inline actions working agreements

- Keep parsing pure and use Pi APIs only from the entry point. Use the preset registry for preset changes.
- Require the colon. Preserve shell variables, skill mentions, escapes and surrounding draft text. Never dispatch built-in slash commands.
- Apply validated settings before execution. Strip directives before sending the prompt. Test cancellation, partial input and stacked autocomplete.

Run `npm test -w packages/pi-toolkit` and the workspace typecheck from the root.
