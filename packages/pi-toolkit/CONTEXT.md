# Pi Toolkit architecture

One workspace, five extension factories:
`src/features/{presets,tools,skill-mentions,inline-actions,overview}/index.ts`.
The root Git package references each in existing relative hook order; the toolkit
manifest exposes the same set for standalone development. Nothing auto-registers
a sibling entry point, so feature filters remain meaningful.

`src/shared/searchable-picker.ts` is the only cross-feature UI module: a
single-select list with type-to-filter built from Pi's TUI primitives, used by
`/tools`, `/preset` and the `$` action pickers. It falls back to `ctx.ui.select`
when the host cannot mount a component, so no feature replaces a picker itself.

Tools/presets share the existing preset-state signal and retain their config
formats. Overview reuses pure parsers/state helpers internally, never their
mutating command handlers. Mentions retains its live skill index/input/provider
stack behavior. Inline actions owns the `input` rewrite for state directives and
stacks on the mentions provider to make one `$` menu; it reaches presets through
`features/presets/registry.ts` instead of importing the implementation. Work,
recap, delegation, crawl and search remain other packages.

Overview: command -> safe live metadata + scoped file projections -> versioned
snapshot -> self-contained escaped HTML -> atomic private file -> optional
platform browser open. No timers/server/model requests. Disk definitions and live
observations are separate. Package/resource paths link to source evidence and
observed capability relationships; unknown introspection is never converted to
absence. Standard managed cache paths are local evidence, not package resolution.

Runtime adapters target Pi 1.10 and guard optional introspection. Provider status uses configured-auth metadata only, never credentials.
MCP declarations/registrations expose policy/tool metadata, not endpoint secrets
or invented connection state. Runtime-specific limitations are documented in
README and visible warnings.

Migration lives in configs/global/migrate-toolkit.py: pure mapping, preview,
backup-first atomic apply, no-op repeat, guarded targeted rollback. The
pi-sync --toolkit-only path updates the published shared package and invokes that
narrow mapping without the normal shared-config replacement. Fresh restore maps
before legacy normalization. User/global and configured remote are the only live
consumer scope; project-owned references require separate approval.

Validate the whole preset before mutation. Preserve the branch snapshot across switches, apply sparse project overrides on clear, and keep loader inspection read-only.

## Research defaults in 0.7.3

Saved project booleans only toggle direct and model-only tools. A provider can use true as permission for on-demand access. `/tools enable|disable` records that opt-in or denial explicitly, including for a tool Pi currently hides, and reports that the owning extension registers it again on the next load. Presets with native loaders skip deferred schemas. Clearing a preset restores native search loads on that branch and drops obsolete pins.
