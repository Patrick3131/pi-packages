---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-work/**
inherits_from: ../../CONTEXT.md
canonical_for: Work packages architecture
---

# Work packages architecture

The wizard discovers open and finished notes in the project work root. It uses repository configuration and source-controlled templates. [Scaffold](scaffold/docs/work) files belong to new projects. Editing a local note does not change the template.

Shared procedures live in [skills](skills). Pi loads package skills directly. Codex links to the same installed directories and their sibling `_shared`. Preserve directory names and relative paths. Repositories own scope, acceptance criteria and testing commands.

Keep readiness, implementation and completion distinct. A plan records intent. Evidence from verification supports completion. Cleanup preserves useful findings and unrelated work.
