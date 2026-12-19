# Work reference

## Templates and testing policy

The planning skill uses the bundled resources under `skills/_shared/`:

- `templates/work-item.md`
- `templates/to-do-list.md`
- `templates/test-plan.md`
- `testing-policy.md`

The testing policy is intentionally risk-based. It allows `No automated test needed`, asks the agent to inspect existing coverage first, uses one cheapest stable layer per failure mode, and defaults to zero to three new automated cases. More cases require distinct named risks. Tests for compiler guarantees, framework behavior, mocks, test helpers, source structure, exact copy, CSS classes, trivial prop forwarding, or duplicate layers are explicitly out of scope.

### Frontmatter

```md
---
status: idea|backlog|in_progress|done|obsolete
owner: engineering
last_reviewed: YYYY-MM-DD
canonical_ref: none
---
```

## Skill injection

Operator skills use `disable-model-invocation: true`. Pi does **not** expand `/skill:…` for extension-injected `sendUserMessage` calls, so `/work` embeds the full skill body in a Pi-compatible block:

```xml
<skill name="…" location="…">
References are relative to ….

…SKILL.md body…
</skill>

…user args…
```

## Implementation readiness

- All packages share one open folder and one finished folder.
- **Type is metadata** (UI grouping only) — no type subfolders.
- `/work` Implement is gated on readiness:
  - three-file package present
  - not `idea` intake
  - `triage` only when classified enough to execute
  - no blocking Open Questions
- Not-ready or incomplete packages still show Implement, labeled with the gate, and require a confirm before handoff.
- User-facing skill outcomes: **COMPLETE** or **BLOCKED** (continuation is internal).

## Configuration

No config file is required. Paths resolve in this order:

1. explicit options (tests / future settings)
2. `PI_WORK_*` environment variables
3. built-in defaults

| Variable | Default | Meaning |
|----------|---------|---------|
| `PI_WORK_ROOT` | `docs/work` | Work root, relative to project cwd unless absolute |
| `PI_WORK_OPEN_DIR` | `work` | Open items directory under the root |
| `PI_WORK_FINISHED_DIR` | `finished` | Finished items directory under the root |

Default layout when unset:

```text
docs/work/work/        # open packages
docs/work/finished/    # completed packages
docs/work/AGENTS.md
docs/work/CONTEXT.md
docs/work/README.md
```

Override only the pieces you need. For example, leaving the last two unset still uses `work` and `finished` under the root:

```bash
export PI_WORK_ROOT=docs/work
```

## Skills (operator-only)

The three core workflow skills and the auxiliary cleanup skill set `disable-model-invocation: true` so they are not auto-injected into the system prompt. Direct skill commands remain available:

- `/skill:task-and-plan-routing`
- `/skill:implement-tdd-review-runner`
- `/skill:plan-and-implement-runner`
- `/skill:work-note-cleanup` (auxiliary; no `/work` cleanup wizard)
- or `/work` handoffs for the three core workflows

Cleanup is retain-first and dry-run by default: protect canonical packages, unresolved decisions, source references and unique research. Offer promotion/linking first, obtain explicit approval for exact deletion paths, then recheck hashes/references/state before acting. Invoking cleanup is not deletion approval.

`/work` handoffs embed the full skill body because extension-injected messages do not expand `/skill:` commands. Both entry points use these exact canonical files. Available subagent tools alone never authorize delegation.

### Existing non-Pi hosts (no maintained copies)

For Codex, link from its user-level `~/.codex/skills` discovery root to the **installed Git package**, not a second source checkout. Verify the installed path with `pi list` and the actual checkout before setting `installed_skills`. For the default Pi agent directory, the current checkout layout is:

```bash
installed_skills="$HOME/.pi/agent/git/github.com/Patrick3131/pi-packages/packages/pi-work/skills"
# Adjust for the verified installation / PI_CODING_AGENT_DIR.
# Check existing targets first; do not overwrite same-name skills or links.
mkdir -p "$HOME/.codex/skills"
for name in task-and-plan-routing implement-tdd-review-runner plan-and-implement-runner work-note-cleanup _shared; do
  ln -s "$installed_skills/$name" "$HOME/.codex/skills/$name"
done
```

`_shared` is a sibling resource link, not another skill. Keep all five links together so relative templates/testing-policy and composite references resolve. Each public skill ships `agents/openai.yaml` with `policy.allow_implicit_invocation: false` for Codex, alongside Pi's frontmatter flag. Invoke explicitly with `$task-and-plan-routing`, `$implement-tdd-review-runner`, `$plan-and-implement-runner`, or `$work-note-cleanup`. For other hosts, verify supported operator-only metadata and actual discovery before deleting their old copies; do not assume they honor Pi or Codex flags.

When container homes are not mutually visible, the installed checkout must be
on an existing shared mount before creating links. Retain Pi's managed install
path as a symlink to that one checkout and point the non-Pi user links at the
visible location; verify a real `pi update` still follows the alias. Move code
only, never the agent directory, credentials, trust, or sessions. Do not create
a second maintained checkout or a synchronization service.

Do not put these links in `.agents/skills` or another directory Pi also scans: the Git package already exposes them to Pi. Do not commit machine-specific absolute links or introduce copying/syncing. After updates, restart/reload the host and verify all four skill names resolve once, explicit invocation works, and sibling resources load. These checks are cutover gates on every affected local/remote installation; source tests cannot prove live discovery. If a gate fails, retain old consumers and roll back only the targeted setting/link changes from backups.
