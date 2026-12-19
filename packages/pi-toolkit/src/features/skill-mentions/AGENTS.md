---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-toolkit/src/features/skill-mentions/**
inherits_from: ../../../AGENTS.md
canonical_for: Skill mentions working agreements
---

# Skill mentions working agreements

- Expand only loaded skills. Respect escaping and literal shell text. Preserve Pi’s leading `/skill:` command.
- Deduplicate expansions. Leave unreadable sources intact and report explicit unknown names.
- Keep autocomplete composable with inline actions. Test cursor positions, pasted text, repeated mentions and paths.

Run `npm test -w packages/pi-toolkit` and the workspace typecheck from the root.
