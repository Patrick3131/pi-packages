---
status: in_progress
owner: engineering
last_reviewed: 2026-11-30
canonical_ref: none
---

# Publish Melon Data and rename the Pi client entry point

## Outcome

Make `@patrick3131/pi-packages/melon-data` the canonical subpath for registry consumers of the Pi toolkit. Consumers installing the toolkit under the Git dependency name `pi-packages` import `pi-packages/melon-data`. Publish a standalone `@melonlabs/melon-data` client on public npm for new Node consumers such as Melon Agents. All three names expose the same functions, types, schemas and errors.

## Decisions and scope

- **D1 — Breaking rename.** Remove the `./research` export in the new toolkit release. Patrick controls the consumers and will update them. Previously published versions remain usable by their existing pins. Call out the breaking change in release notes and choose a new minor release while the toolkit is on 0.x.
- **D2 — One implementation.** Make the existing [client entry](../../../src/melon-data.ts) the starting point for the renamed entry. Build the public SDK and toolkit entry from that source. Keep model-facing tool names such as `ad_library`, `crawl` and `crawl_read`. Preserve Node ESM, declarations, the public symbol surface, and caller-supplied configuration, working directory and cancellation.
- **D3 — Separate distribution.** Keep the Pi toolkit’s existing Git and GitHub Packages distribution. The standalone public npm tarball should contain built JS, types, license and SDK usage docs, install without Pi or GitHub credentials, and import without service credentials. Melon Agents should declare `@melonlabs/melon-data` as a regular dependency so installing an agent also installs the SDK. Live discovery uses separate runtime credentials. The npm organization is `melonlabs`; confirm release access for the `melon-data` team when publishing. [npm team access](https://www.npmjs.com/settings/melonlabs/teams/team/melon-data/access)
- **D4 — Consumer cutover.** Release and verify the new toolkit first. Patrick can then change imports and dependency pins together in each consumer. New Melon Agents integration and provisioning live API accounts are follow-up work.

## Verified baseline and affected consumers

The [root manifest](../../../package.json) exports `./melon-data` from the same compiled files as the [SDK manifest](../../../packages/melon-data/package.json). The [build](../../../tsup.melon-data.config.ts), [Git prepare hook](../../../scripts/prepare-melon-data.mjs) and [smoke script](../../../scripts/crawl-capability-smoke.mjs) use the new entry. Independent [toolkit](../../../.github/workflows/publish.yml) and [SDK](../../../.github/workflows/publish-melon-data.yml) tag workflows own registry publication. Implementation and local package verification are complete. Actual registry publication and downstream rollout remain open.

In the sibling `melon-labs` checkout, `apps/agents/package.json` pins the scoped toolkit at **0.3.1**. Five files under `apps/agents/src/tools/` import the old entry: `crawl.ts`, `web_answer.ts`, `social_post.ts`, `social_profile_posts.ts` and `social_profile.ts`. The sixth is `apps/agents/extraction/smoke.mjs`. Update these along with the manifest and root lockfile in a consumer-owned change. Re-scan before cutover for newer callers.

## Acceptance

- [x] A packed toolkit exposes the whole client surface through `./melon-data` and omits `./research`. Both scoped and Git-alias installs resolve the new entry. Pi extensions still register their existing tools.
- [ ] A clean Node project installs the standalone package from public npm without GitHub package authentication, imports JS and types, and can call an operation with explicitly configured transport.
- [ ] Release notes include the old and new import, first supporting version, installation instructions and the consumer checklist. Record the toolkit/SDK release versions separately from Patrick’s downstream migration status.

[Implementation checklist](2026-11-30-technical-melon-data-package-to-do-list.md) · [Verification plan](2026-11-30-technical-melon-data-package-test.md)

## Open Questions

None for implementation.
