# Tool picker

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
