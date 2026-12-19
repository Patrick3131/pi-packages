# Global Pi restore snapshot

Sanitized copy of the personal Pi coding-agent setup. This is **not** a published package.

## What is here

| File | Restores to |
| --- | --- |
| `settings.json` | `~/.pi/agent/settings.json` |
| `presets.json` | `~/.pi/agent/presets.json` |
| `crawl4ai.json` | `~/.pi/agent/extensions/crawl4ai.json` |
| `APPEND_SYSTEM.md` | `~/.pi/agent/APPEND_SYSTEM.md` |
| `mcp.json` | `~/.pi/agent/mcp.json` |
| `mcp-policy.ts` | `~/.pi/agent/extensions/mcp-policy.ts` |
| `subagent.json` | `~/.pi/agent/extensions/subagent/config.json` |
| `agents/*.md` | `~/.pi/agent/agents/*.md` |
| `worktree-setup.mjs` | `~/.pi/agent/extensions/subagent/worktree-setup.mjs` |

## Restore

Run `./configs/global/restore.sh` from the repository root. Back up settings before `--force`. Use `--agents-only` for agent definitions. Never copy credentials, sessions, trust state or caches. Log in separately on each host. Preserve intentional empty filters and local overrides.

## Shared resources

Shared packages are installed as one Git-backed package. Its three operator-only
work skills load from canonical `packages/pi-work/skills/`; `/work` embeds the
same source. Repositories own local scope, commands, permissions, architecture,
and feature-specific work paths, not copied generic workflow bodies.

Before activating this snapshot on any existing local or remote setup, inventory
same-name skills in all discovery roots and verify duplicate-free Pi and existing
non-Pi discovery before deleting consumer copies. See
`packages/pi-work/README.md` for user-level Codex links to the installed package's
three directories plus sibling `_shared`; no tracked absolute links, copies, or
new syncing are needed. The package provides:

- `packages/pi-work` — three shared operator skills and `/work`

- `packages/pi-toolkit` — `/preset`, `/tools`, `$` skill mentions, `$model:`/`$tools:`/`$thinking:`/`$preset:` inline actions, and My Pi HTML `/overview`; independently filterable feature entry points
- `packages/pi-discovery` — `web_search_searxng` and `web_answer` (off by default)

## Custom agent definitions

Fresh/full restore includes the same definitions. Existing differing files are
retained unless `--force` is explicit; unrelated custom agents are never deleted.
`pi update --extensions` updates this source checkout, **not** the installed agent
files: run the agents-only restore from that checkout, then `/reload` or start a
fresh Pi session. On remote hosts, set `PI_CODING_AGENT_DIR=/data/pi-agent`.
Verify user-scope discovery before deleting an identical project copy; retain
intentional project-specific variants rather than replacing them by name alone.
The researcher uses the host’s enabled discovery and crawl extensions; its `tools`
list is an allowlist, not a provider installer. It prefers `web_answer` for web
research, falls back to `web_search_searxng` for raw URL enumeration or
engine/date-scoped queries, verifies pages with `crawl`/`crawl_read`, and leaves browser interaction to an interactive operator. Repo inspection uses `ffgrep`/`fffind`/`ls`/`read`; it has no `edit` tool,
so it cannot modify the user's repository.
It also names the package’s bounded `crawl4ai.scrape`, `crawl4ai.crawl`, and
`crawl4ai.extract` specialists so it can recommend one to its caller, but it has
no subagent tool and cannot run them: the parent verifies provider availability
and authorization, passes exact saved paths to reuse existing evidence, and
treats the recommendation as a bounded handoff, not delegated work. Routine reads
stay direct; CLI-based nested agent launches are not an alternative.
This is a Pi subagent definition, not a Codex skill or a cross-host agent
registration.

## Delegation policy

`packages/pi-delegation` carries the standing delegation policy: work directly
by default; only request/instruction-authorized delegation uses bounded existing
builtin roles and fresh concise evidence. Available tools alone do not authorize
it. Keep small sequential edits, credentialed work, decisions, verification,
acceptance, and publication with the parent. No project phase agents or required
scripted workflows are introduced.

Use [Pi sync](../../README.md#sync-local-pi-and-melon-remote) for coordinated updates. Run `/reload` afterwards.
