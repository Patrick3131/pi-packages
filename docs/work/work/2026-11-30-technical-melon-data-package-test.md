---
status: in_progress
owner: engineering
last_reviewed: 2026-11-30
canonical_ref: 2026-11-30-technical-melon-data-package.md
---

# Melon Data verification plan

| Risk | Cheapest proof |
| --- | --- |
| A renamed entry drops functions or public types, or the two distributions drift | Pack before/after, compare exported names and declaration surfaces, then install both candidate tarballs outside the workspace. Compile a TypeScript consumer and import representative discovery and crawl functions in plain Node. Confirm `./research` is absent from the new toolkit exports. |
| npm/Git installation relies on unpublished files, dev tools or Pi peers | Check pack file lists. Exercise the Git preparation paths, including Pi’s dev-dependency-omitting install, and the scoped toolkit import. Install the public SDK tarball in a clean project with ignored scripts and no Pi dependency. After publication, run `npm install @melonlabs/melon-data` in a fresh project using the public npm registry without registry credentials. Also install a packed consumer that declares the SDK as a dependency and verify a plain Node import succeeds before adding live-service credentials. |
| The migration changes Pi tools or breaks consumers at runtime | Reuse the Discovery and Crawl4AI workspace tests and root typecheck. Exercise the client with controlled transport. On the released pin run the downstream Agents workspace checks and extraction smoke, including its non-TypeScript import. |

Baseline commands include `npm test --workspace=packages/pi-discovery`, `npm test --workspace=packages/pi-crawl4ai`, `npm run typecheck` and `npm pack --dry-run`. Use the renamed build command before packing. Capture release versions, tarball import results and consumer check outcomes during implementation. Live source coverage and credentials provisioning are independent of this packaging change.

## Local verification, 2026-11-30

- A clean checkout passed `npm ci`, `npm run typecheck`, `npm test` and `npm run test:melon-data-package`. The latter installed both tarballs outside the workspace, compiled a strict NodeNext consumer, imported the SDK through a packed agent dependency, rejected the old subpath, and executed a search against a controlled transport.
- Compared the new bundle against a fresh build of the pre-migration entry. All 60 runtime exports match and the declaration files are byte-identical.
- Tested the toolkit as a local Git dependency under the alias `pi-packages`. A Node consumer imported `pi-packages/melon-data`; a separate Pi-style production install with `--omit=dev --legacy-peer-deps` retained every registered extension source.
- The standalone tarball contains JS, declarations, the package manifest, README and license notices. Both release workflows passed actionlint. Live registry installation and downstream cutover are release-time checks.
