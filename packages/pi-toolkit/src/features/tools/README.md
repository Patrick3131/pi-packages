> Feature of [pi-toolkit](../../../README.md); no separate installation needed.

# pi-tools

Pi package that registers `/tools` and project tool defaults.

## Project defaults

`<cwd>/.pi/tools.json` is a map of **decisions you made**, e.g.:

```json
{
  "read": true,
  "bash": true,
  "web_search_searxng": false,
  "agent_browser": false
}
```

- Names are the full `/tools` registry names; values must be `true` or `false`.
- The file is read, never reconciled. Nothing about starting, resuming, or
  using a session rewrites it; only an explicit save, `/tools enable` or
  `/tools disable` writes.
- A name the file does not mention keeps Pi's normal behavior for that session.
  Names set to `true` are enabled and names set to `false` are disabled when the
  file is applied.
- If a tool is not registered in the current session — a restricted tool list, an
  MCP server that has not connected yet, an extension that failed to load, or a
  delegated subagent session — the file is left alone. Nothing is deleted or
  flipped, and `/tools print` lists saved names it cannot see here as
  unavailable.
- A missing file is not created until you save. A malformed file is reported and
  refused rather than replaced.

## Session vs defaults

| Action | Effect |
| --- | --- |
| Enter/Space in `/tools` | This session only, for declared-switch tools |
| `Ctrl+S` in `/tools` | Merge this session's declared-switch decisions into `.pi/tools.json` |
| `/tools save` | Same as `Ctrl+S` |
| `/tools enable <name> [name...]` | Record `true` for each tool — a durable project opt-in even when this session cannot activate it |
| `/tools disable <name> [name...]` | Record `false` for each tool |
| New session / `/preset` → `(none)` | Read `.pi/tools.json` |

Saving merges: it rewrites only declared-switch tools (see Status reporting), and
preserves every other key, so saving from a smaller catalog cannot drop
preferences it cannot see. Other sessions are unaffected until they read the file.

Defaults are applied to a fresh session only. A session that already has a tool
set — resumed, forked, reloaded, or owned by a preset — keeps it, and a
delegated subagent session skips project activation. Research extensions check
project denials even in delegated and restored sessions.

## Status reporting

The picker separates tool availability from activation:

- **Declared switch** (`direct`, `model-only`) — listed as a toggle. `enabled` and
  `disabled` reflect the active set, and Enter/Space changes it for this session.
- **Indirect** (`deferred`, `codemode`) — listed in a read-only section with the
  exposure as its badge. They are reachable through `tool_search` or `codemode`
  while inactive, so Enter/Space does nothing; `?` still expands details. The
  section is for a complete overview, not for saving a decision.
- **Not enabled — opt-in available** (`hidden`) — separate read-only rows with
  a `not enabled` badge and exact `/tools enable <name>` command, then `/reload`
  or a new session. Enter/Space never activates them; Ctrl+S never writes them.
- Other **hidden** tools are counted separately as denied, approval-required or
  unknown. Use `/tools explain <name>` for the exact reason. Configuration, CLI,
  project and preset denials are not overcome by an opt-in command.

`Tab` / `Shift+Tab` cycle `all → active → inactive`. The active and inactive views
contain only declared-switch rows; the indirect and opt-in read-only sections are shown only in
`all`.

`/tools print` always dumps the complete catalog with those statuses. Toggles are
read back from Pi after a change, so a tool that cannot be activated is never
reported as enabled, and exposure itself is managed by the owning extension's
configuration. For a `hidden` tool that exposes an opt-in decision, `/tools
enable <name>` records it and a reload registers the tool again; a denial is
recorded with `/tools disable <name>`.

`/tools list` is the glanceable counterpart: a compact roster with one line per
tool, grouped active / inactive / loaded / indirect / opt-in / denied / approval / unknown hidden under a count
summary. It skips the unavailable-saved section and saved-preferences warnings
that the diagnostic dump reports.

## Commands

- `/tools` — picker. Type to filter; `Tab` cycles all/active/inactive. Enter/Space
  toggles a declared tool, `?` expands details (including read-only indirect rows),
  `Ctrl+S` merges project defaults, Esc closes. Printable letters are always search
  input; actions use non-letter keys.
- `/tools print` / `/tools print crawl` — transcript dump, not sent to the model
- `/tools list` / `/tools list crawl` — compact one-line roster grouped by
  reachability, not sent to the model
- Bare `/tools` opens the interactive picker in the TUI and automatically
  prints the catalog in non-TUI clients such as Pi Web.
- `/tools save` — merge the current session's declared-switch decisions into
  `.pi/tools.json`
- `/tools enable <name> [name...]` — record `true` in `.pi/tools.json` for each
  tool, including a hidden one this session cannot activate. Merges; unknown
  names abort without a write. A declared switch follows immediately, and an
  indirect or hidden tool registers on the next load (`/reload` or a new
  session).
- `/tools disable <name> [name...]` — record `false` the same way. It can add a
  project denial, which research extensions check even in delegated and
  restored sessions.

## Startup roster

`PI_TOOLS_LIST_AT_START=1` prints the `/tools list` roster automatically when a
fresh session starts (`startup` or `new`). A resumed, forked, or reloaded
session replays its transcript — including a roster printed earlier — so
nothing is reprinted; delegated subagent sessions and sessions that already
declare a tool loadout stay quiet. A preset-driven or CLI-selected session
still gets the roster — it describes the catalog and is independent of who
owns activation. The switch lives in the environment, not in
`.pi/tools.json`: that file stays a map of tool decisions, and a display key
would leak into the override and save logic.

The startup roster is the catalog at that moment. MCP servers that are still
connecting register later; `/tools` shows the live state.

## Install

```bash
pi install git:github.com/Patrick3131/pi-packages
```

Do **not** also keep `~/.pi/agent/extensions/tools.ts`.

Explicit CLI --tools/--exclude-tools/--no-tools selection owns startup ahead of
project defaults. Research denials apply even to restored tools.

Use `/tools search <words>`, `/tools explain <name>` and `/tools stats` for read-only inspection. Loaded tools appear separately from on-demand tools. Byte counts estimate UTF-8 declaration size.

Inspection (`/tools`, list, print, search, explain, stats, startup roster) never
writes configuration. `/tools explain` retains full reasons and opt-in commands;
`/tools list` keeps opt-in commands untruncated. Unknown third-party hidden
reasons stay `unavailable (hidden)`. Research settings may also grant permission;
enabling never claims a hidden tool is active. Only the provider's registration policy grants access.
