---
owner: repo-maintainers
last_verified: 2026-12-19
applies_to: packages/pi-delegation/**
inherits_from: ../../CONTEXT.md
canonical_for: Delegation architecture
---

# Delegation architecture

Pi assembles the prompt before each turn. The hook appends guidance only when delegation is available, preserving earlier extensions’ text. The caller still needs authorization.

The check order is deliberate:

1. **Capability first.** `selectedTools.includes("subagent")` — `selectedTools`
   reflects the active preset and CLI flags, so a preset or `--tools` allowlist
   without subagents gets nothing. This is a visibility gate, not delegation
   authorization; the policy requires the current request or applicable
   user/project instructions to authorize a launch.
2. **Idempotence second.** If the prompt already contains
   `## Delegation policy`, decline. That keeps a personal `APPEND_SYSTEM.md` copy
   of the same policy from being injected twice, which would waste tokens and
   read like two competing instructions.

## What is deliberately not here

- **No repository detection.** Guidance visibility depends on capability, not
  `.pi/agents` or a working-directory allowlist. Authorized handoffs use existing
  builtin roles, subject to actual resolution and capability restrictions.
- **No agent definitions or workflow engine.** This package carries policy only.
  Bounded worker/reviewer handoffs need no project phase agents or scripted
  stages. Worker/research context is chosen per task: fork can reuse relevant
  current investigation and decisions to avoid repeated reading; fresh fits a
  bounded brief or avoids noisy/stale inherited history. Neither is the blanket
  worker preference. Independent reviewers remain fresh and read-only. Select
  context explicitly where supported; inheritance does not widen authority or
  replace current-file checks. Per-run deadline/checkpoint controls
  remain the installed host's responsibility, not global timeout changes.

## Verification

`src/guidance.ts` is pure, so the injection decision is unit-tested without a Pi
runtime: append when the tool is active, decline without it, decline when the
heading is already present, and one-blank-line separation. The handler itself is
typechecked against Pi's own `ExtensionHandler<BeforeAgentStartEvent,
BeforeAgentStartEventResult>`, which is the strongest available check over the
hook contract short of running Pi.

Recognize indirect subagent access only when a native loader is active and the capability is visible. Delegation guidance never grants permission.
