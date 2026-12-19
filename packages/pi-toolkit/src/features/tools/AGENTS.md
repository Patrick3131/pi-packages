---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-toolkit/src/features/tools/**
inherits_from: ../../../AGENTS.md
canonical_for: Tool picker working agreements
---

# Tool picker working agreements

- `.pi/tools.json` is input only. No lifecycle event (`session_start`,
  `before_agent_start`, picker open, print) may write or create it.
- Only explicit user actions write: `Ctrl+S` / `/tools save`, which merges the
  declared-switch tools this session registers (`direct`, `model-only`);
  `/tools enable` and `/tools disable`, which record one decision per named tool
  even when Pi cannot activate it. Every write merges and preserves every other
  key byte-for-byte.
- An enable is the durable opt-in a research extension reads at registration. It
  cannot activate a `hidden` or `deferred` tool: report that the decision applies
  on the next registration (`/reload` or a new session) and never claim it is
  active. Unknown names, a malformed file, and a delegated child session abort
  the write.
- The picker is `shared/searchable-picker.ts` in toggle mode. Typing always
  filters; no printable letter is an action. `?` expands details, `Ctrl+S` saves,
  Enter/Space activate selectable rows without closing; section headings and
  read-only rows are ignored. `Tab`/`Shift+Tab` cycle all/active/inactive;
  active/inactive contain only declared-switch rows. Esc closes.
- Match Tab, `?`, and `Ctrl+S` with `matchesKey`, not literal bytes; Kitty CSI-u
  and modifyOtherKeys encode them differently from legacy terminals.
- Never append freshly registered names as `false`, and never prune names the
  current catalog lacks. Absence means unknown, never "removed". A save never
  writes `codemode`, `deferred`, or `hidden` names, because their reachability is
  exposure rather than this file; only an explicit `/tools enable|disable`
  records an entry for them.

Read back the actual active set after toggling. Respect CLI selection, project and preset denials. Keep read-only rows out of saves. Never call tool APIs during module load. Startup rosters stay quiet in child and loadout sessions.

Run `npm test -w packages/pi-toolkit` and the workspace typecheck from the root.
