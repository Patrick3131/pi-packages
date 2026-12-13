import assert from "node:assert/strict";
import test from "node:test";

import {
	firstLine,
	hiddenToolReason,
	inspectTools,
	formatParameters,
	formatSource,
	formatToolDetails,
	formatToolSummary,
	formatToolsDump,
	formatToolsList,
	formatUnavailableSaved,
	isDeclaredSwitch,
	isHiddenTool,
	isIndirectlyReachable,
	toolStatus,
	type ToolLike,
} from "../../src/features/tools/format.js";

const crawl: ToolLike = {
	name: "crawl",
	description: "Crawl a URL and extract markdown.\nKeeps browser state.",
	parameters: {
		type: "object",
		required: ["url"],
		properties: {
			url: { type: "string", description: "Page to crawl" },
			depth: { type: "number", description: "Link depth" },
		},
	},
	promptGuidelines: ["Prefer crawl over fetch for JS-heavy pages."],
	sourceInfo: {
		path: "/packages/pi-crawl4ai/src/index.ts",
		source: "pi-crawl4ai",
		scope: "user",
		origin: "package",
	},
};

test("firstLine keeps only the opening sentence", () => {
	assert.equal(firstLine("Crawl a URL.\nMore later."), "Crawl a URL.");
});

test("formatSource includes package name and path", () => {
	assert.match(formatSource(crawl.sourceInfo), /pi-crawl4ai/);
	assert.match(formatSource(crawl.sourceInfo), /pi-crawl4ai\/src\/index.ts/);
	assert.equal(formatSource(undefined), "unknown");
});

test("formatParameters marks optional fields and keeps descriptions", () => {
	assert.deepEqual(formatParameters(crawl.parameters), [
		"url: string — Page to crawl",
		"depth?: number — Link depth",
	]);
	assert.deepEqual(formatParameters(undefined), []);
});

test("formatToolSummary is a single-line preview", () => {
	assert.equal(formatToolSummary(crawl), "Crawl a URL and extract markdown.  ·  pi-crawl4ai");
});

test("formatToolDetails includes status, source, params, and guidelines", () => {
	const details = formatToolDetails(crawl, { enabled: true });
	assert.match(details, /status: enabled/);
	assert.match(details, /source: pi-crawl4ai/);
	assert.match(details, /Crawl a URL and extract markdown/);
	assert.match(details, /url: string — Page to crawl/);
	assert.match(details, /depth\?: number — Link depth/);
	assert.match(details, /Prefer crawl over fetch/);
});

test("an inactive indirect tool is reported as reachable, not plainly disabled", () => {
	assert.equal(toolStatus({ ...crawl, exposure: "deferred" }, { enabled: false }), "inactive (indirect via deferred)");
	assert.equal(toolStatus({ ...crawl, exposure: "codemode" }, { enabled: false }), "inactive (indirect via codemode)");
	assert.equal(toolStatus({ ...crawl, exposure: "deferred" }, { enabled: true }), "enabled");
});

test("a hidden tool is unavailable rather than toggleable", () => {
	assert.equal(toolStatus({ ...crawl, exposure: "hidden" }, { enabled: false }), "unavailable (hidden)");
	assert.match(formatToolDetails({ ...crawl, exposure: "hidden" }, { enabled: false }), /exposure: hidden/);
});

test("only a declared-switch exposure is a real on/off decision", () => {
	// Declared to the model while active, so the session toggle is enforced.
	assert.equal(isDeclaredSwitch({ ...crawl, exposure: "direct" }), true);
	assert.equal(isDeclaredSwitch({ ...crawl, exposure: "model-only" }), true);
	// Pi's registration default, and what a catalog without exposure metadata means.
	assert.equal(isDeclaredSwitch(crawl), true);
	// Reachable while inactive, so "off" is not a decision: tool_search or a script
	// can still reach them, and activation has no effect on a hidden tool.
	assert.equal(isDeclaredSwitch({ ...crawl, exposure: "codemode" }), false);
	assert.equal(isDeclaredSwitch({ ...crawl, exposure: "deferred" }), false);
	assert.equal(isDeclaredSwitch({ ...crawl, exposure: "hidden" }), false);
});

test("indirect and hidden reachability follow the exposure", () => {
	assert.equal(isIndirectlyReachable({ ...crawl, exposure: "deferred" }), true);
	assert.equal(isIndirectlyReachable({ ...crawl, exposure: "codemode" }), true);
	assert.equal(isIndirectlyReachable({ ...crawl, exposure: "direct" }), false);
	assert.equal(isIndirectlyReachable(crawl), false);
	assert.equal(isHiddenTool({ ...crawl, exposure: "hidden" }), true);
	assert.equal(isHiddenTool({ ...crawl, exposure: "deferred" }), false);
});

test("formatToolsDump lists every tool without sending extra metadata", () => {
	const dump = formatToolsDump([crawl, { name: "read", description: "Read a file" }], {
		enabledTools: ["read"],
	});
	assert.match(dump, /crawl {2}\[disabled\]/);
	assert.match(dump, /read {2}\[enabled\]/);
	assert.match(dump, /---/);
});

test("formatToolsDump distinguishes indirect reachability", () => {
	const dump = formatToolsDump(
		[
			{ name: "mcp__admin__save", description: "Save", exposure: "deferred" },
			{ name: "mcp__admin__gone", description: "Gone", exposure: "hidden" },
		],
		{ enabledTools: [] },
	);
	assert.match(dump, /mcp__admin__save {2}\[inactive \(indirect via deferred\)\]/);
	assert.match(dump, /mcp__admin__gone {2}\[unavailable \(hidden\)\]/);
});

test("formatUnavailableSaved reports preserved names and stays empty otherwise", () => {
	assert.equal(formatUnavailableSaved([]), "");
	const text = formatUnavailableSaved(["mcp__gone__one", "mcp__gone__two"]);
	assert.match(text, /not registered in this session/);
	assert.match(text, /mcp__gone__one/);
	assert.match(text, /mcp__gone__two/);
});


test("formatToolsList groups by reachability with a count summary", () => {
	const list = formatToolsList(
		[
			{ name: "read", description: "Read a file from disk" },
			{ name: "bash", description: "Run a shell command" },
			{ name: "stripe-docs", description: "Read Stripe documentation or API reference" },
			{ name: "crawl_read", description: "Read a saved crawl page", exposure: "deferred" },
			{ name: "mcp__admin__gone", description: "Gone", exposure: "hidden" },
		],
		{ enabledTools: ["read"] },
	);
	assert.match(list, /Tools \(5\) — 1 active · 2 inactive · 1 indirect · 1 hidden/);
	assert.match(list, /active:\n  read {2,}Read a file from disk/);
	assert.match(list, /inactive:\n  bash {2,}Run a shell command\n  stripe-docs {2,}Read Stripe documentation or API reference/);
	assert.match(list, /indirect \(no active loader\):\n  crawl_read/);
	assert.match(list, /hidden:\n  mcp__admin__gone/);
});

test("without an active set the roster claims no on/off state", () => {
	const list = formatToolsList([{ name: "read", description: "Read a file" }]);
	assert.match(list, /Tools \(1\) — 1 declared/);
	assert.match(list, /declared:\n  read {2,}Read a file/);
	assert.doesNotMatch(list, /active|inactive/);
});

test("long descriptions are truncated to one line", () => {
	const list = formatToolsList([{ name: "read", description: "x".repeat(100) }], { enabledTools: [] });
	assert.match(list, /x{71}…/);
	assert.doesNotMatch(list, /x{72}/);
});

test("an empty catalog prints a quiet line", () => {
	assert.equal(formatToolsList([]), "No tools are registered.");
});

test("inspection reports branch loading and never changes activation", () => {
	const tools = [{ ...crawl, exposure: "deferred", namespace: { name: "pages" } }];
	const active = new Set(["tool_search"]);
	assert.match(inspectTools(tools, active, "search", "pages"), /on demand via tool_search.*pi-crawl4ai/);
	assert.match(inspectTools(tools, active, "stats", ""), /declarations 0 UTF-8 bytes/);
	assert.deepEqual([...active], ["tool_search"]);
	active.add("crawl");
	assert.match(inspectTools(tools, active, "explain", "crawl"), /loaded/);
});


test("hiddenToolReason parses only exact hidden policy prefixes and preserves opt-in commands", () => {
	const name = "provider_" + "long_".repeat(25);
	const cases = [
		["disabled by configuration", "denied", "denied by configuration"],
		["excluded by CLI", "denied", "denied by CLI"],
		["project denial or invalid tools.json", "denied", "denied by project"],
		["blocked by the current preset", "denied", "denied by preset"],
		["requires interactive approval", "approval", "requires interactive approval"],
		[`requires opt-in: /tools enable ${name}`, "opt-in", "not enabled (opt-in available)"],
		["requires explicit provider opt-in", "opt-in", "not enabled (opt-in available)"],
	];
	for (const [reason, kind, status] of cases) {
		const tool = { name, description: `Unavailable (${reason}). Provider summary`, exposure: "hidden" };
		assert.equal(hiddenToolReason(tool)?.kind, kind);
		assert.equal(hiddenToolReason(tool)?.reason, reason);
		assert.equal(toolStatus(tool, { enabled: true }), status);
		assert.ok(formatToolDetails(tool).includes(reason));
		const explain = inspectTools([tool], new Set([name]), "explain", name);
		assert.ok(explain.includes(status));
		if (kind === "opt-in") {
			assert.equal(hiddenToolReason(tool)?.command, `/tools enable ${name}`);
			assert.ok(formatToolsList([tool]).includes(`/tools enable ${name}`));
			assert.ok(formatToolDetails(tool).includes(`/tools enable ${name}`));
			// A legacy reason carries no command, so explain must still name it.
			assert.ok(explain.includes(`/tools enable ${name}`));
		}
		assert.equal(hiddenToolReason({ ...tool, exposure: "deferred" }), undefined);
	}
	for (const description of ["Unavailable (third party). Original", "Prefix Unavailable (excluded by CLI). Original",
		"Unavailable (excluded by CLI).", "Unavailable (requires opt-in: /tools enable other). Original", "Unavailable (toString). Original"]) {
		const tool = { name, description, exposure: "hidden" };
		assert.equal(hiddenToolReason(tool)?.kind, "unknown");
		assert.equal(toolStatus(tool), "unavailable (hidden)");
		assert.ok(formatToolDetails(tool).includes(description));
		// An unknown prefix keeps the recovery description in explain, not just the reason.
		assert.ok(inspectTools([tool], new Set([name]), "explain", name).includes(firstLine(description)));
	}
});
