# Shared Melon Data and Pi cleanup

Implementation plan · 18 December 2026 · Reviewed against pi-packages at `3205c94` plus local changes

**Goal** — Implement each research operation once. Given the same inputs, options and provider responses, Pi and Eve should make the same requests, report the same facts, and offer the same next steps. Keep Pi installable as one package and preserve current tool names, permissions and user settings.

## Decisions

- Keep two products in this repo. The root is the Pi package. [packages/melon-data](../packages/melon-data) owns the standalone Node SDK. Keep the existing Git source, GitHub Packages release and public SDK release. No new registry, repository, runtime or deployment is needed.
- Keep the root [Pi manifest](../package.json) and resource paths stable. The six Pi directories can remain internal modules. Remove redundant workspace manifests only once the root owns their dependencies, build and test commands and no supported standalone loader requires them. The number of manifests is secondary to one installation.
- Pi imports narrow, framework-independent TypeScript feature entry points from `packages/melon-data/src`. The published SDK exports those same functions via its Node entry. Avoid importing the whole SDK at Pi startup or depending on a workspace link to an unbuilt `dist`. Compare the source and packed SDK in tests.
- Keep the installed Git checkout. Remote bootstrap and updates use `configs/global/restore.sh` there. Five Codex links currently depend on `packages/pi-work/skills`. A future npm-only Pi release requires replacing those dependencies, migrating filters and reviewing the public file list first. See [Pi package documentation](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/packages.md).
- Preserve the existing [Pi sync](../scripts/pi-sync.py) safeguards for machine configuration, revision checks and remote coordination. Let Pi install and update the package. Do not copy extension files into global directories or install Git and npm copies together.

## Ownership

| Owner | Responsibility |
| --- | --- |
| Melon Data | Definitions, schemas, provider-specific validation, defaults, requests, cancellation, retry and pagination semantics, normalized results, evidence, compact summaries, errors and recovery guidance |
| Pi | Registration, native discovery, tool permissions, approval wording, terminal rendering, receipts, session state and local paths |
| Melon Agents | Eve registration, native schema conversion, provider selection, authorization, allowed URLs, workspace and file containment, retention, session scoping and model output wiring |
| Studio and other applications | Agent objectives, enabled capabilities, business decisions specific to each agent, verification criteria and delivery |

Use ordinary functions and the existing result types. Keep common defaults in the SDK. Allow callers to pass an explicit budget when the product requires it. Preserve full structured data for programmatic use and bounded text for the model. Never make destination paths, permissions or credentials model-controlled. Leave unsupported capabilities unavailable on that host.

## Implementation order

Each numbered step should be independently reviewable. Keep pure file moves separate from behavioral changes. Run the relevant checks before advancing.

### 1. Capture the baseline and protect in-progress work

- [ ] Record working trees and branch heads in all affected repositories. Preserve pending delegation, picker, web researcher, config and sync edits, including the new companion TypeScript file. Keep the requested work-note deletions separate. Preserve changes in the installed Pi checkout, including its modified lockfile.
- [ ] Inventory public JS and type exports, Pi extension paths, skills, commands, crawl roles, default tool visibility and saved filters. Capture the list of discovered tests, including Jest crawl tests. Run existing checks on the baseline and record pre-existing failures.
- [ ] Use local, sanitized fixtures for equivalent requests through Pi, Eve direct calls and Eve research tools wherever each feature is already exposed. Do not register extra tools for comparison. Start with one Ad Library search, a paginated YouTube transcript and a crawl followed by a read. Compare requests, results, errors and compact output. Document intentional host differences.

### 2. Retire obsolete integrations and files

- [x] Clear the historical contents of `docs/work` locally. Keep both empty folders via .gitkeep. Preserve the reusable scaffold under `packages/pi-work/scaffold`.
- [ ] In `melon-remote`, remove the dedicated installer call, Dockerfile copy and permissions, installer script and obsolete documentation. Review the plugin settings and updater for Melon-only assumptions. Preserve the Paseo service, unrelated plugins, Pi bootstrap, worktree and preview commands. Verify fresh and persisted fixtures with `python3 tests/paseo-work-skills.test.py /path/to/pi-packages` and check shell syntax.
- [ ] Roll out the installer removal before deleting the plugin source. If an installed copy exists, verify both ID `melon` and source `Patrick3131/pi-packages:paseo-melon` before using the supported uninstall mechanism. Confirm it stays absent after restart. Never purge the general Paseo profile, daemon keys or user workspaces.
- [ ] Delete `paseo-melon/` and its references in root guidance and docs. Update the installed Git copy through Pi after release. Review old local test artifacts for a direct match. Retire the merged modernization worktree only after checking tracked, untracked and ignored work and confirming it is unused. Remove obsolete generated root `dist/research.*` files. Preserve crawl evidence, personal settings and unrelated browser state.

### 3. Move existing consumers off the toolkit export

- [ ] In `melon-labs/apps/agents`, change the five tools and `extraction/smoke.mjs` to import the standalone SDK. Verify the baseline SDK (currently 0.2.6) supplies every symbol and compatible behavior before switching. Update the manifest and lockfile, typecheck, run tests and exercise the existing container extraction smoke test.
- [ ] Search all consumers for the Git alias and scoped toolkit subpath. Keep the current export through the cutover. Defer removal to a separate breaking toolkit release after step 7. Keep the standalone SDK API stable.

### 4. Move SDK ownership without changing behavior

- [ ] Start with Ad Library and Reddit. Move the shared feature files and tests into `packages/melon-data/src` and its test directory. Keep Pi-specific batch journals, approvals, receipts and rendering in Pi. Move the public entry, declaration build and SDK configuration into the SDK package. Keep root commands as thin delegates.
- [ ] Move web search, web answer, YouTube, social and Amazon in the same pattern. Move crawl execution, reading, interaction, extraction, error handling and evidence last. Preserve session manifests, revision IDs and continuation semantics. Move helpers by responsibility, using the original 42 discovery and 27 crawl files in the SDK import graph as an inventory.
- [ ] Keep NodeNext-compatible imports and test the Pi loader. Adjust the crawl TypeScript root and Jest discovery for moved sources. Run declaration builds and compare test inventories so tests cannot silently disappear. Add a small import check preventing SDK dependencies on Pi, Eve or application modules.
- [ ] Verify that SDK builds and tests run independently of installed Pi tooling. The public SDK tarball should contain only compiled code, types, documentation and license. No Pi, TUI or Eve runtime is required.

### 5. Finish behavior sharing

- [ ] For each feature, compare Pi tools with both Eve paths in `melon-agents/packages/tool-providers/src/providers/melon-data`. Move shared defaults, error interpretation, continuations and summaries into the SDK. Replace local provider-specific rules with calls to these functions. Keep Eve's application-specific row mapping only where needed.
- [ ] Review YouTube and Reddit limits, transcript windows, social pagination, ad detail URLs and partial responses, web source handling, crawl truncation and blocked sources. Retain intentional explicit budgets. Remove stale Pi-specific description rewriting from Eve after confirming the SDK carries no host approval language.
- [ ] For each feature, compare one representative fixture through source and packed SDK, including Reddit thread versus search defaults. Extend existing fixtures for malformed input, missing data, cancellation, pagination and model output size. Check that shared semantics agree and no host gains a new tool, file access or execution permission. Keep the agent free to choose its research strategy.

### 6. Simplify the Pi package

- [ ] Keep one root Pi manifest with separate native extension entry points. Consolidate redundant Pi workspace metadata incrementally. Preserve `packages/pi-work/skills`, scaffold assets, subagents and resource selectors. Replace the duplicate Pi research policies with one Pi-only module when both loaders can resolve it. Update the old identical-copy rule and test actual exposure and denials.
- [ ] Declare runtime dependencies in the package that loads them. Keep host-provided Pi packages and TypeBox as host peers for the toolkit, with concrete development versions for tests. Keep SDK dependencies sufficient for a plain Node install. Keep the Git prepare fallback while the toolkit subpath still depends on it.
- [ ] Exercise a clean Git install with dev dependencies omitted and no existing dist, a packed toolkit in a clean directory, and local development. Inspect the tarball allowlist for unwanted tests, fixtures, personal configs and secrets. Verify discovery once per tool and skill with skills enabled, explicit empty filters and exclusions, presets, child-only tools and the crawl, scrape and extract roles.
- [ ] Keep the existing native Pi update flow and test sync in isolated homes against fresh and persisted settings. Update README, AGENTS, CONTEXT, package guidance and workflows together. Avoid unrelated changes to testing frameworks and agent prompts.

### 7. Release and verify

- [ ] Run Pi CI on the configured Node 22.19 and 24 matrix. Run `npm ci`, `npm run typecheck`, `npm run typecheck:configs`, `npm run test:research`, `npm test`, `npm run build`, `npm run test:melon-data-package` and `npm pack --dry-run`. Ensure SDK tests and the dist-free Git check are included. Run existing release checks.
- [ ] Test consumers against a packed candidate before publication. Publish the SDK through `melon-data-v<version>` and verify an exact anonymous npm install. Release the toolkit from the same tested source via its existing tag workflow. Coordinate the default Git branch update because unpinned Pi clients use that branch.
- [ ] Replace the temporary baseline pin in `melon-labs/apps/agents` with the exact released SDK. Refresh the lockfile and repeat typechecks, tests and the container extraction smoke test. Confirm no legacy imports remain.
- [ ] Pin the SDK in Melon Agents. Run tool-provider typechecks and tests including direct and research channels. Repack the affected private provider and any required dependents. Update Studio's vendor archive, manifest and lockfile. Run `node --import tsx --test deployment/tests/catalog.test.ts`, `npm run check` and `npm run test:projects -- --owner`.
- [ ] Verify local Pi before remote sync. Check existing Codex links, tool visibility and skill discovery after reload. Roll Studio out through its own release workflow. Confirm live versions and a read-only research check without sending messages or scheduling work.

**Later cleanup** — Once all supported consumers have switched, remove the toolkit SDK subpath and obsolete prepare workaround in a separately announced breaking release. Update `scripts/test-melon-data-package.mjs` and release checks together. Verify clean installs again.

**Rollback** — Record previous Git revisions, package versions, installed filters, vendor archives and Studio image digests before each cutover. Revert the affected consumer and lockfile together. Restore the last tested Git revision through the coordinated update process if Pi fails. Keep prior SDK releases available. Do not overwrite personal settings, restore the retired plugin automatically or delete research data.

**Done** — A shared behavior change is implemented once, verified through both adapters and shipped through existing release paths. One Pi install works locally and remotely, the standalone SDK works in plain Node, and the retired plugin stays absent.
