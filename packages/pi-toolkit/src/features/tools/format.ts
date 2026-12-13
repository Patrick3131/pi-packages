export interface ToolSourceInfoLike {
	path: string;
	source: string;
	scope: string;
	origin: string;
	baseDir?: string;
}

export interface ToolLike {
	name: string;
	description: string;
	parameters?: unknown;
	promptGuidelines?: string[];
	sourceInfo?: ToolSourceInfoLike;
	namespace?: {name: string};
	/** Pi's exposure for this tool: how the model can reach it, from `pi.getAllTools()`. */
	exposure?: string;
}

/** Exposures whose tools stay callable without being declared to the model. */
const INDIRECT_EXPOSURES = new Set(["codemode", "deferred"]);

/**
 * Exposures where the active-set toggle is a decision Pi enforces: the tool is
 * declared to the model while active.
 *
 * `codemode` and `deferred` tools stay callable and discoverable while inactive,
 * and `hidden` tools cannot be activated at all, so a picker row for them would
 * offer a control that does nothing — and a saved decision the file cannot honor.
 */
const DECLARED_SWITCH_EXPOSURES = new Set(["direct", "model-only"]);

/** Whether declaring this tool to the model is a real, enforced decision. */
export function isDeclaredSwitch(tool: ToolLike): boolean {
	return tool.exposure === undefined || DECLARED_SWITCH_EXPOSURES.has(tool.exposure);
}

/** Whether the tool stays callable without being declared to the model. */
export function isIndirectlyReachable(tool: ToolLike): boolean {
	return tool.exposure !== undefined && INDIRECT_EXPOSURES.has(tool.exposure);
}

/** Whether the tool is registered but cannot be activated at all. */
export function isHiddenTool(tool: ToolLike): boolean {
	return tool.exposure === "hidden";
}
export interface HiddenToolReason {
	kind: "opt-in" | "denied" | "approval" | "unknown";
	reason: string;
	status: string;
	command?: string;
}

/** Presentation only: a hidden definition's exact policy prefix is not authorization. */
export function hiddenToolReason(tool: ToolLike): HiddenToolReason | undefined {
	if (!isHiddenTool(tool)) return undefined;
	const unknown: HiddenToolReason = { kind: "unknown", reason: "", status: "unavailable (hidden)" };
	if (!tool.description.startsWith("Unavailable (")) return unknown;
	const end = tool.description.indexOf("). ", 13);
	if (end < 0) return unknown;
	const reason = tool.description.slice(13, end);
	const command = `/tools enable ${tool.name}`;
	if (reason === `requires opt-in: ${command}` || reason === "requires explicit provider opt-in") {
		return { kind: "opt-in", reason, command, status: "not enabled (opt-in available)" };
	}
	const denials: Record<string, string> = {
		"disabled by configuration": "denied by configuration",
		"excluded by CLI": "denied by CLI",
		"project denial or invalid tools.json": "denied by project",
		"blocked by the current preset": "denied by preset",
	};
	if (Object.hasOwn(denials, reason)) return { kind: "denied", reason, status: denials[reason] };
	if (reason === "requires interactive approval") return { kind: "approval", reason, status: reason };
	return { ...unknown, reason };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function firstLine(text: string): string {
	const line = text.split(/\r?\n/, 1)[0]?.trim() ?? "";
	return line;
}

export function formatSource(sourceInfo: ToolSourceInfoLike | undefined): string {
	if (!sourceInfo) {
		return "unknown";
	}

	const location = [sourceInfo.source, sourceInfo.scope, sourceInfo.origin].filter(Boolean).join(" · ");
	if (sourceInfo.path && sourceInfo.path !== sourceInfo.source) {
		return `${location} (${sourceInfo.path})`;
	}
	return location || sourceInfo.path || "unknown";
}

/**
 * How this session can actually reach the tool.
 *
 * Membership in the active set only means "declared to the model". Tools with
 * `codemode` or `deferred` exposure stay callable from codemode scripts and
 * `tool_search` while inactive, and `hidden` tools cannot be activated at all,
 * so plain enabled/disabled would misreport both.
 */
export function toolStatus(tool: ToolLike, options?: { enabled?: boolean }): string {
	const exposure = tool.exposure;
	if (exposure === "hidden") {
		return hiddenToolReason(tool)!.status;
	}
	if (options?.enabled === undefined) {
		return exposure && INDIRECT_EXPOSURES.has(exposure) ? `indirect (${exposure})` : "declared";
	}
	if (options.enabled) {
		return "enabled";
	}
	return exposure && INDIRECT_EXPOSURES.has(exposure) ? `inactive (indirect via ${exposure})` : "disabled";
}

function schemaType(schema: unknown): string {
	if (!isRecord(schema)) {
		return "unknown";
	}
	if (typeof schema.type === "string") {
		return schema.type;
	}
	if (Array.isArray(schema.anyOf)) {
		const types = schema.anyOf.map((entry) => schemaType(entry)).filter((type) => type !== "null" && type !== "unknown");
		if (types.length === 0) {
			return "unknown";
		}
		return [...new Set(types)].join(" | ");
	}
	if (isRecord(schema.properties)) {
		return "object";
	}
	if (schema.items !== undefined) {
		return "array";
	}
	return "unknown";
}

export function formatParameters(parameters: unknown): string[] {
	if (!isRecord(parameters) || !isRecord(parameters.properties)) {
		return [];
	}

	const required = new Set(
		Array.isArray(parameters.required)
			? parameters.required.filter((name): name is string => typeof name === "string")
			: [],
	);

	return Object.entries(parameters.properties).map(([name, schema]) => {
		const optional = !required.has(name);
		const type = schemaType(schema);
		const description = isRecord(schema) && typeof schema.description === "string" ? schema.description : "";
		const suffix = description ? ` — ${description}` : "";
		return `${name}${optional ? "?" : ""}: ${type}${suffix}`;
	});
}

export function formatToolSummary(tool: ToolLike): string {
	const description = firstLine(tool.description) || "No description";
	const source = [tool.namespace?.name, tool.sourceInfo?.source].filter(Boolean).join(" · ");
	return source ? `${description}  ·  ${source}` : description;
}

export function formatToolDetails(tool: ToolLike, options?: { enabled?: boolean }): string {
	const lines: string[] = [];
	if (options?.enabled !== undefined || tool.exposure !== undefined) {
		lines.push(`status: ${toolStatus(tool, options)}`);
	}
	if (tool.exposure !== undefined) {
		lines.push(`exposure: ${tool.exposure}`);
	}
	const hidden = hiddenToolReason(tool);
	if (hidden?.reason) lines.push(`reason: ${hidden.reason}`);
	if (hidden?.command) lines.push(`action: ${hidden.command} — then /reload or start a new session`);
	if (tool.namespace) lines.push("namespace: " + tool.namespace.name);
	lines.push(`source: ${formatSource(tool.sourceInfo)}`);

	const description = tool.description.trim() || "No description";
	lines.push("", description);

	const parameters = formatParameters(tool.parameters);
	if (parameters.length > 0) {
		lines.push("", "parameters:");
		for (const parameter of parameters) {
			lines.push(`  ${parameter}`);
		}
	} else if (tool.parameters !== undefined) {
		try {
			lines.push("", "parameters:", `  ${JSON.stringify(tool.parameters)}`);
		} catch {
			lines.push("", "parameters: (unreadable schema)");
		}
	}

	if (tool.promptGuidelines && tool.promptGuidelines.length > 0) {
		lines.push("", "guidelines:");
		for (const guideline of tool.promptGuidelines) {
			lines.push(`  - ${guideline}`);
		}
	}

	return lines.join("\n");
}

export function formatToolsDump(tools: ToolLike[], options?: { enabledTools?: Iterable<string> }): string {
	const enabled = options?.enabledTools ? new Set(options.enabledTools) : undefined;
	return tools
		.map((tool) => {
			const status = toolStatus(tool, enabled ? { enabled: enabled.has(tool.name) } : undefined);
			return `${tool.name}  [${status}]\n${formatToolDetails(tool, enabled ? { enabled: enabled.has(tool.name) } : undefined)}`;
		})
		.join("\n\n---\n\n");
}

export interface ToolsListOptions {
	enabledTools?: Iterable<string>;
}

const LIST_DESCRIPTION_LIMIT = 72;
const LIST_NAME_COLUMN = 28;

function truncateLine(text: string, limit: number): string {
	if (text.length <= limit) {
		return text;
	}
	return `${text.slice(0, limit - 1).trimEnd()}…`;
}

function listRow(tool: ToolLike, column: number): string {
	const hidden = hiddenToolReason(tool);
	const description = hidden?.command ?? firstLine(tool.description);
	if (!description) {
		return `  ${tool.name}`;
	}
	const gap = " ".repeat(Math.max(2, column - tool.name.length));
	return `  ${tool.name}${gap}${hidden?.command ? description : truncateLine(description, LIST_DESCRIPTION_LIMIT)}`;
}

/**
 * Compact roster: one line per tool, grouped by reachability. This is the
 * glanceable counterpart to formatToolsDump, which stays the diagnostic dump.
 * When no active set is known, declared tools are listed without an on/off
 * claim instead of being reported as all enabled or all disabled.
 */
export function formatToolsList(tools: ToolLike[], options?: ToolsListOptions): string {
	if (tools.length === 0) {
		return "No tools are registered.";
	}

	const enabled = options?.enabledTools === undefined ? undefined : new Set(options.enabledTools);
	const byName = (left: ToolLike, right: ToolLike): number =>
		left.name.localeCompare(right.name, undefined, { sensitivity: "base", numeric: true });

	const declared: ToolLike[] = [];
	const active: ToolLike[] = [];
	const inactive: ToolLike[] = [];
	const loaded: ToolLike[] = [];
	const indirect: ToolLike[] = [];
	const hidden: ToolLike[] = [];
	for (const tool of tools) {
		if (isHiddenTool(tool)) {
			hidden.push(tool);
		} else if (isIndirectlyReachable(tool)) {
			(enabled?.has(tool.name) ? loaded : indirect).push(tool);
		} else if (enabled === undefined) {
			declared.push(tool);
		} else if (enabled.has(tool.name)) {
			active.push(tool);
		} else {
			inactive.push(tool);
		}
	}

	const column = Math.min(Math.max(...tools.map((tool) => tool.name.length)), LIST_NAME_COLUMN) + 2;
	const summaryParts: string[] = [];
	if (enabled === undefined) {
		if (declared.length > 0) {
			summaryParts.push(`${declared.length} declared`);
		}
	} else {
		if (active.length > 0) {
			summaryParts.push(`${active.length} active`);
		}
		if (inactive.length > 0) {
			summaryParts.push(`${inactive.length} inactive`);
		}
	}
	if (loaded.length) summaryParts.push(loaded.length + " loaded");
	if (indirect.length > 0) {
		summaryParts.push(`${indirect.length} indirect`);
	}
	if (hidden.length > 0) {
		for (const kind of ["opt-in", "denied", "approval", "unknown"] as const) {
			const count = hidden.filter(tool => hiddenToolReason(tool)?.kind === kind).length;
			if (count) summaryParts.push(`${count} ${kind === "unknown" ? "hidden" : kind}`);
		}
	}

	const sections: string[][] = [];
	const pushSection = (header: string, members: ToolLike[]): void => {
		if (members.length === 0) {
			return;
		}
		sections.push([`${header}:`, ...members.sort(byName).map((tool) => listRow(tool, column))]);
	};

	if (enabled === undefined) {
		pushSection("declared", declared);
	} else {
		pushSection("active", active);
		pushSection("inactive", inactive);
	}
	pushSection("loaded on this branch", loaded);
	const loaders = ["tool_search", "codemode"].filter(name => enabled?.has(name));
	pushSection(enabled ? "indirect (" + (loaders.join(" or ") || "no active loader") + ")" : "indirect", indirect);
	pushSection("not enabled — opt-in available", hidden.filter(tool => hiddenToolReason(tool)?.kind === "opt-in"));
	pushSection("denied", hidden.filter(tool => hiddenToolReason(tool)?.kind === "denied"));
	pushSection("requires interactive approval", hidden.filter(tool => hiddenToolReason(tool)?.kind === "approval"));
	pushSection("hidden", hidden.filter(tool => hiddenToolReason(tool)?.kind === "unknown"));

	const lines = [`Tools (${tools.length})${summaryParts.length > 0 ? ` — ${summaryParts.join(" · ")}` : ""}`];
	for (const section of sections) {
		lines.push("", ...section);
	}
	return lines.join("\n");
}

/**
 * Names saved in `.pi/tools.json` that this session does not register. They are
 * kept on disk by a save but cannot take effect here, so they are reported
 * instead of being presented as ordinary tools.
 */
export function formatUnavailableSaved(names: string[]): string {
	if (names.length === 0) {
		return "";
	}
	const header = `Saved but not registered in this session (kept by save, not applied):`;
	return [header, ...names.map((name) => `  - ${name}`)].join("\n");
}

export function inspectTools(tools: ToolLike[], active: Set<string>, action: string, query: string): string {
	const matches = tools.filter(t => action === "explain" ? t.name === query :
		query.toLowerCase().split(/\s+/).every(word =>
			[t.name, t.namespace?.name, t.description].join(" ").toLowerCase().includes(word)));
	if (!matches.length) return "Unavailable or unregistered in this session. Check provider opt-in and CLI filters.";
	const rows = matches.map(tool => {
		const {name, description, parameters} = tool;
		const bytes = Buffer.byteLength(JSON.stringify({name, description, parameters}));
		const loaders = ["tool_search", "codemode"].filter(n => active.has(n));
		const hidden = hiddenToolReason(tool);
		const status = hidden ? hidden.status : isIndirectlyReachable(tool)
			? active.has(name) ? "loaded" : loaders.length ? "on demand via " + loaders.join("/") : "no active loader"
			: active.has(name) ? "declared" : "inactive";
		// Explain names the policy reason in one line; the full details dump stays in
		// `/tools print` and the picker's `?` view. An unknown prefix keeps the original
		// description so recovery text is not lost, and a legacy opt-in reason still
		// names the command.
		const detail = action === "explain" && hidden?.reason && hidden.kind !== "unknown"
			? hidden.command && !hidden.reason.includes(hidden.command)
				? `${hidden.reason} · ${hidden.command}`
				: hidden.reason
			: firstLine(description);
		return {bytes, declared: !hidden && active.has(name), text: [name, status, tool.namespace?.name, tool.sourceInfo?.source, bytes+" B", detail].filter(Boolean).join(" · ")};
	});
	const total = rows.reduce((sum,row) => sum + (row.declared ? row.bytes : 0), 0);
	return [rows.length + " tools · estimated active declarations " + total + " UTF-8 bytes", ...rows.map(r => r.text)].join("\n");
}
