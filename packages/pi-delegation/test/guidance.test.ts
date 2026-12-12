import assert from "node:assert/strict";
import test from "node:test";

import {
  appendDelegationGuidance,
  DELEGATION_GUIDANCE,
  DELEGATION_HEADING,
} from "../src/guidance.js";

test("appends the policy when the session can delegate", () => {
  const prompt = appendDelegationGuidance({
    selectedTools: ["read", "bash", "subagent"],
    systemPrompt: "You are Pi.\n",
  });

  assert.ok(prompt);
  assert.ok(prompt.startsWith("You are Pi."));
  assert.ok(prompt.endsWith(DELEGATION_GUIDANCE));
  assert.equal(prompt.slice(0, "You are Pi.".length), "You are Pi.");
});

test("separates the policy from the prompt with exactly one blank line", () => {
  const prompt = appendDelegationGuidance({
    selectedTools: ["subagent"],
    systemPrompt: "You are Pi.\n\n\n",
  });

  assert.ok(prompt);
  assert.ok(prompt.startsWith("You are Pi.\n\n## Delegation policy"));
});

test("stays inert without the subagent tool", () => {
  for (const selectedTools of [undefined, [], ["read", "bash", "edit"]]) {
    assert.equal(
      appendDelegationGuidance({ selectedTools, systemPrompt: "You are Pi." }),
      undefined,
    );
  }
});

test("does not duplicate a policy already present in the prompt", () => {
  // An APPEND_SYSTEM.md copy of the same policy must not be doubled up.
  assert.equal(
    appendDelegationGuidance({
      selectedTools: ["subagent"],
      systemPrompt: `You are Pi.\n\n${DELEGATION_GUIDANCE}`,
    }),
    undefined,
  );
});

test("keeps the parent-owned limits in the policy text", () => {
  // Capability-gated injection must not grant authority or imply phase agents.
  assert.ok(DELEGATION_GUIDANCE.includes("Work directly by default"));
  assert.ok(DELEGATION_GUIDANCE.includes("instructions authorize delegation"));
  assert.ok(DELEGATION_GUIDANCE.includes("risk alone do not authorize it"));
  assert.ok(DELEGATION_GUIDANCE.includes("Keep with the parent"));
  assert.ok(DELEGATION_GUIDANCE.includes("fresh-context"));
  assert.ok(DELEGATION_GUIDANCE.includes("read-only"));
  assert.match(DELEGATION_GUIDANCE, /Choose worker\/research context per task/);
  assert.match(DELEGATION_GUIDANCE, /Fork\nwhen relevant current parent investigation/);
  assert.match(DELEGATION_GUIDANCE, /Independent reviewers remain\nfresh and read-only/);
  assert.doesNotMatch(DELEGATION_GUIDANCE, /Use fresh context|Fork only for/);
  assert.ok(DELEGATION_GUIDANCE.includes("publication authority"));
  assert.doesNotMatch(DELEGATION_GUIDANCE, /work-item-(?:router|researcher|writer|reviewer)|test-validator|implement-tdd-review-\*/);
});

test("indirect delegation requires both a visible capability and a loader", async () => {
  const { default: register } = await import("../src/index.js");
  let handler: (event: unknown) => { systemPrompt: string } | undefined;
  let exposure = "deferred";
  register({
    on(_name: string, callback: typeof handler) { handler = callback; },
    getAllTools: () => [{ name: "subagent", exposure }],
  } as unknown as Parameters<typeof register>[0]);
  const prompt = (...selectedTools: string[]) =>
    handler({ systemPrompt: "Pi", systemPromptOptions: { selectedTools } });
  assert.equal(prompt("read"), undefined);
  assert.ok(prompt("tool_search")?.systemPrompt.includes(DELEGATION_HEADING));
  exposure = "hidden";
  assert.equal(prompt("codemode"), undefined);
});
