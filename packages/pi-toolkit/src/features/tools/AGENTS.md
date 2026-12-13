---
owner: repo-maintainers
last_verified: 2026-11-09
applies_to: packages/pi-toolkit/src/features/tools/**
inherits_from: ../../../AGENTS.md
canonical_for: pi-tools package conventions
---

# pi-tools — AGENTS.md

## Purpose

`/tools` picker plus project `.pi/tools.json` defaults.

## Rules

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
- A name the file does not mention keeps Pi's native choice. Applying the file
  only turns mentioned tools on or off; it is never a whole-catalog denylist.
- A delegated child session (`ctx.sessionManager.getHeader()?.parentSession`)
  neither applies nor saves project preferences; it receives its tools from the
  agent that launched it.
- A malformed file is reported and refused, not replaced.
- Apply defaults only to a fresh session: skip when a preset owns the tool set
  (`preset-state` on the current branch via `getBranch`) or the transcript
  already declares a loadout.
- Status shown in the picker and print comes from Pi: `exposure` separates
  declared, indirectly reachable, and hidden tools. Only declared tools are
  toggleable; indirect tools appear in a read-only section with their exposure as
  a badge. Hidden opt-ins appear in a separate read-only `Not enabled — opt-in
  available` section with `/tools enable <name>` then `/reload` or a new session.
  Other hidden tools are counted as denied/approval/unknown, with an explain
  pointer; never imply enable bypasses a denial. No hidden row is current,
  selectable, saved by Ctrl+S, or present in active/inactive filters.
- Parse only exact hidden policy prefixes for presentation, never authorization.
  Keep legacy opt-in reason compatibility; list/explain retain full commands.
- Filter state is session-local and never saved. It is derived from the read-back
  active set, so a toggle that changes membership immediately re-applies the view.
- A section heading or `selectable: false` row is overview only: never save it,
  never treat activation as a decision, and keep it out of the non-TUI selector.
- Do not call `getActiveTools` / `setActiveTools` during module load.
- Print dumps go through `appendEntry("tools-print")`.
- `/tools list` and the `PI_TOOLS_LIST_AT_START=1` startup roster use the same
  `tools-print` entry with `mode: "list"`: the roster is a display surface, so
  its switch lives in the environment and it never reads or writes
  `.pi/tools.json`, prints only on `startup`/`new`, and stays quiet in delegated
  child sessions and loadout-declared sessions.
- Job lists stay in `presets.json`.

## Commands

```bash
npm test --workspace=packages/pi-toolkit
npm run typecheck --workspace=packages/pi-toolkit
```

Explicit CLI --tools/--exclude-tools/--no-tools selection owns startup ahead of
project defaults. Research denials apply even to restored tools.

Use `/tools search <words>`, `/tools explain <name>` and `/tools stats` for read-only inspection. Loaded tools appear separately from on-demand tools. Byte counts estimate UTF-8 declaration size.

Ignore saved activation for indirect tools on both initial and late registration.
