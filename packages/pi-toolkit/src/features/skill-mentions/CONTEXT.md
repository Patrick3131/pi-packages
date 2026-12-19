---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-toolkit/src/features/skill-mentions/**
inherits_from: ../../../CONTEXT.md
canonical_for: Skill mentions architecture
---

# Skill mentions architecture

The input hook expands loaded skills in message order. It reads the skill body from its existing source so a mention and the slash command use the same material. A leading `/skill:` remains Pi’s responsibility. Unknown shell variables stay literal. Directive tokens belong to inline actions.
