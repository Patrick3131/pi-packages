---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: /**
inherits_from: none
canonical_for: Research and Pi ownership
---

# Pi packages context

The [root manifest](package.json) distributes one Pi installation. Feature entry points stay independent so filters, presets and Codex skill links survive upgrades. The installed Git checkout also supplies [machine restore](configs/global/README.md).

## Research

[Melon Data](packages/melon-data/src) owns provider contracts, normalization, errors, retries, pagination and compact evidence. Pi loads narrow TypeScript modules directly so an install with development dependencies omitted works without a build. Eve and Labs consume the compiled npm package.

[Discovery](packages/pi-discovery/CONTEXT.md) and [Crawl](packages/pi-crawl4ai/CONTEXT.md) register Pi resources. The [shared policy](packages/pi-shared/src/research-policy.ts) keeps availability separate from activation. A provider can be authorized without loading its schema at startup.

Eve owns authorization, workspace boundaries and application rows. Identical provider facts should yield identical recovery advice. See the [parity plan](docs/research-parity.md).

## Local workflow

[Toolkit](packages/pi-toolkit/CONTEXT.md) manages session choices. [Work](packages/pi-work/CONTEXT.md) owns the scaffold and skills. [Delegation](packages/pi-delegation/CONTEXT.md) contributes prompt guidance. [Recap](packages/pi-recap/CONTEXT.md) reads session history for local exports.

The SDK and toolkit have independent release tags. Retain the toolkit SDK subpath until a separate breaking release. See the [migration plan](docs/melon-data-migration.md).
