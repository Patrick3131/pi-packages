---
status: in_progress
owner: engineering
last_reviewed: 2026-11-30
canonical_ref: 2026-11-30-technical-melon-data-package.md
---

# Melon Data implementation checklist

| Slice | Observable outcome | Owns | Dependency and check |
| --- | --- | --- | --- |
| Toolkit and SDK release | Both tarballs expose the new client and Pi still loads its tools | Pi repository entry, manifests, build, smoke, CI and current guides | Check packed artifacts against the [test plan](2026-11-30-technical-melon-data-package-test.md), then verify the published versions. |
| Consumer migration | Melon Labs imports resolve at build and runtime | Melon Labs Agents tool modules, extraction smoke, app manifest and root lockfile | Requires the released toolkit version with the new subpath. Run affected workspace checks and the extraction import smoke with its documented setup. |

- [x] Snapshot public JS exports and type declarations. Rename the entry, build script/config, output and references; remove the legacy export. Refresh package documentation and Git preparation instructions.
- [x] Package `@melonlabs/melon-data` from the same implementation for public access on npmjs.org. Verify publisher permissions and the team’s package access at release time. [npm team access](https://www.npmjs.com/settings/melonlabs/teams/team/melon-data/access) Separate its public npm publish job, package allowlist and version checks from the GitHub Packages toolkit release. Keep registry credentials out of built artifacts.
- [x] Run clean tarball and Pi smoke checks.
- [ ] Release the toolkit and public SDK through their intended registries, verify versions and document install/access requirements.
- [ ] Hand off the six verified import sites and first supporting toolkit version to Patrick. In the consumer change, bump the pin and lockfile, replace the import paths and test before deploying. Roll back imports and pin together if needed.
- [ ] Record release and consumer evidence separately. Move the work package to finished when the scoped deliverables are verified.
