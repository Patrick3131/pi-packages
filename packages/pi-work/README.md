# Work packages

## Quick start

```bash
# In a project
/work init          # create docs/work structure
/work new           # create a structured work package from conversation
/work               # browse open packages
/work finished      # browse finished packages
/work plan-implement "add export csv" # plan, checkpoint, and implement
```

Browsing open work offers to scaffold if the configured work root is missing.

### `/work` actions

After selecting a package:

1. **Read primary** — send a read/summarize prompt for the primary doc
2. **Read full package** — primary + to-do + test
3. **Inject paths** — put package paths into chat as active context
4. **Implement** — hand off to `implement-tdd-review-runner`

Implement is gated on readiness, but a not-ready or incomplete package can still be handed off after a confirm. Moving a completed package to `finished/` is done by the implementation skill, not by the wizard.

### Subcommands

| Command | Description |
|---------|-------------|
| `/work` | Browse open work (grouped by type in the view) |
| `/work open [query]` | Open only, optional filter |
| `/work finished [query]` | Finished archive |
| `/work all [query]` | Both lifecycles |
| `/work init` | Scaffold structure (never overwrites existing files) |
| `/work new [topic]` | Create package via planning skill |
| `/work plan [topic]` | Alias of `new` |
| `/work plan-implement [topic]` | Plan, optionally commit docs, then implement |
| `/work help` | Help text |

`/work` browsing needs an interactive UI. Without one, it lists packages instead of opening the select wizard.

## Work package convention

Implementation-ready work is **three files** with the same dated base name:

```text
docs/work/work/YYYY-MM-DD-<type>-<slug>.md
docs/work/work/YYYY-MM-DD-<type>-<slug>-to-do-list.md
docs/work/work/YYYY-MM-DD-<type>-<slug>-test.md
```

On `COMPLETE`, the implementation skill marks all three `done` and moves them together to the finished directory (`docs/work/finished/` by default). The `/work` wizard does not move files.

See [configuration and skills](REFERENCE.md) for settings, skill links and operator workflows.
