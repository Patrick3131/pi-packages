---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-toolkit/src/features/tools/**
inherits_from: ../../../CONTEXT.md
canonical_for: Tool picker architecture
---

# Tool picker architecture

The project file records explicit choices. Live catalogs vary by child session, startup timing and loader availability. Replacing preferences with one catalog could erase user choices. Only explicit saves and named enable or disable commands merge changes.

`/tools list` is the compact roster counterpart: one line per tool grouped
active/inactive/indirect/hidden under a count summary. It is a transcript
entry like the dump and reports no saved-preferences warnings.

`Tab`/`Shift+Tab` cycle `all → active → inactive`; active and inactive contain only
declared-switch rows, and the filter is session-local. `?` expands details and
`Ctrl+S` saves; printable letters remain search input.

Explicit CLI --tools/--exclude-tools/--no-tools selection owns startup ahead of
project defaults. Research denials apply even to restored tools.

Use `/tools search <words>`, `/tools explain <name>` and `/tools stats` for read-only inspection. Loaded tools appear separately from on-demand tools. Byte counts estimate UTF-8 declaration size.
