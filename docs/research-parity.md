# Research parity and compact guidance

This plan extends the active research improvement goal. Keep the existing repositories, Git install, public SDK, Pi paths and Eve permissions. No new framework, persistence or Discovery service changes.

## Why behavior diverged

The first migration shared transport and tool definitions. Eve still interpreted returned data while converting it to rows. A successful request can therefore produce contradictory advice. Compare the decisions visible to callers as well as requests.

| Finding | Required outcome |
| --- | --- |
| Eve discarded a valid Instagram scan ID when the pending count was absent or null. | Offer a follow-up when an ID exists unless pending is explicitly zero. Preserve unknown counts. |
| A Meta domain search may return a resolved page. Eve kept only cursors. | Show the page ID and a new search request. Never pass the page ID as a cursor. |
| Missing ad activity was rendered as inactive. | Distinguish true, false and unknown. Keep advertiser evidence filters. |
| Only some ad branches disclosed incomplete results. | Share partial coverage, exhausted and repeated cursor advice across platforms. Never recommend the same successful page again. |
| Seven social and YouTube mappings repeated failure handling. | Reuse SDK guidance, including malformed responses, missing records and retry advice. Propagate cancellation. |
| Pi guidance repeated setup, internal details and stale release instructions. | Follow the Melon Labs split. README covers use, AGENTS covers working agreements and checks, CONTEXT covers ownership and rationale. Keep guidance within 75 lines and link detailed references. |

## Implementation and verification

1. Reproduce the differences with synthetic responses. Cover missing, null, zero and positive counts, incomplete pages, restarts, normal and repeated cursors, missing activity and errors.
2. Keep decisions in Melon Data. Pi loads source. Eve consumes the published SDK. Compare both against equivalent fixtures, including applicable direct and research paths. Keep Pi receipts and approval prompts, Eve access checks and row presentation local.
3. Check all shared operations for drift in inputs, limits, partial results, failures, pagination and next actions. Preserve explicit product budgets, tool availability and host-specific evidence. Do not equate identical wording with identical behavior.
4. Compact root and package guidance. Keep the work scaffold, commands, safety constraints, setup references and pending local edits intact. Check links and guidance lengths.
5. Verify the SDK source, build and packed install, Pi discovery, Eve providers and Studio catalog and owner integration. Run the Labs extraction check. Resolve failures before release.
6. Publish the tested versions via the existing tag workflows. Pin the exact SDK in Melon Agents and Labs. Repack the provider in Studio and refresh lockfiles. Commit and push directly without PRs. Sync local and remote Pi without replacing settings. Leave deployments to the existing workflows.

## Acceptance

For equal inputs, configuration and source responses, hosts agree on facts, status, recovery and continuation. Test each corrected edge case at the adapter boundary. Preserve public contracts and record any remaining limitations. The earlier migration plan remains the reference for deferred breaking changes.
