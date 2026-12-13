import type { AutocompleteItem } from "@earendil-works/pi-tui";

import { firstLine, type ToolLike } from "./format.js";

export type ToolsCommand =
	| { action: "picker" }
	| { action: "search" | "explain" | "stats"; query: string }
	| { action: "print"; query: string }
	| { action: "list"; query: string }
	| { action: "save" }
	| { action: "enable" | "disable"; query: string }
	| { action: "unknown"; raw: string };

const PRINT_COMMAND = "print";
const LIST_COMMAND = "list";
const SAVE_COMMAND = "save";
const ENABLE_COMMAND = "enable";
const DISABLE_COMMAND = "disable";

export function parseToolsArgs(args: string): ToolsCommand {
	const trimmed = args.trim();
	if (!trimmed) {
		return { action: "picker" };
	}

	const [first, ...rest] = trimmed.split(/\s+/);
	const action = first.toLowerCase();
	if (action === "search" || action === "explain" || action === "stats") {
		return {action, query: rest.join(" ")};
	}
	if (first?.toLowerCase() === PRINT_COMMAND) {
		return { action: "print", query: rest.join(" ").trim() };
	}
	if (first?.toLowerCase() === SAVE_COMMAND && rest.length === 0) {
		return { action: "save" };
	}
	if (
		(first?.toLowerCase() === ENABLE_COMMAND || first?.toLowerCase() === DISABLE_COMMAND)
	) {
		// Names are required; the handler reports usage rather than guessing.
		return {
			action: first.toLowerCase() === ENABLE_COMMAND ? "enable" : "disable",
			query: rest.join(" ").trim(),
		};
	}
	if (first?.toLowerCase() === LIST_COMMAND) {
		return { action: "list", query: rest.join(" ").trim() };
	}

	return { action: "unknown", raw: trimmed };
}

function normalizeName(value: string): string {
	return value.trim().toLowerCase();
}

function stripTrailingPlural(value: string): string {
	if (value.length > 4 && value.endsWith("s") && !value.endsWith("ss")) {
		return value.slice(0, -1);
	}
	return value;
}

export function matchTools<T extends { name: string }>(tools: T[], query: string): T[] {
	const raw = normalizeName(query);
	if (!raw) {
		return [...tools];
	}

	const stemmed = stripTrailingPlural(raw);
	const exact = tools.filter((tool) => normalizeName(tool.name) === raw);
	if (exact.length > 0) {
		return exact;
	}

	const prefix = tools.filter((tool) => {
		const name = normalizeName(tool.name);
		return name.startsWith(raw) || (stemmed !== raw && name.startsWith(stemmed));
	});
	if (prefix.length > 0) {
		return prefix;
	}

	return tools.filter((tool) => {
		const name = normalizeName(tool.name);
		return name.includes(raw) || name.includes(stemmed) || (stemmed.length >= 4 && raw.startsWith(name));
	});
}

export function getToolsArgumentCompletions(
	argumentPrefix: string,
	tools: ToolLike[],
): AutocompleteItem[] | null {
	const text = argumentPrefix;
	const tokens = text.trim().split(/\s+/).filter(Boolean);
	const first = tokens[0] ?? "";
	const hasTrailingSpace = text.length > 0 && /\s$/.test(text);

	if (tokens.length === 0 || (tokens.length === 1 && !hasTrailingSpace)) {
		const commands = [
			{value:"search", label:"search", description:"Inspect names, namespaces and descriptions without activation"},
			{value:"explain", label:"explain", description:"Explain current reachability"},
			{value:"stats", label:"stats", description:"Estimate declaration bytes"},
			{
				value: PRINT_COMMAND,
				label: PRINT_COMMAND,
				description: "Dump tool details into the session (not sent to the model)",
			},
			{
				value: LIST_COMMAND,
				label: LIST_COMMAND,
				description: "Compact one-line tool roster in the session (not sent to the model)",
			},
			{
				value: SAVE_COMMAND,
				label: SAVE_COMMAND,
				description: "Write the current session tools to .pi/tools.json",
			},
			{
				value: ENABLE_COMMAND,
				label: ENABLE_COMMAND,
				description: "Save a project opt-in, including for a hidden tool, and reload to register it",
			},
			{
				value: DISABLE_COMMAND,
				label: DISABLE_COMMAND,
				description: "Save a project denial for a tool",
			},
		].filter((item) => item.value.startsWith(first.toLowerCase()));
		return commands.length > 0 ? commands : null;
	}

	const verb = first.toLowerCase();
	if (
		verb !== PRINT_COMMAND &&
		verb !== LIST_COMMAND &&
		verb !== ENABLE_COMMAND &&
		verb !== DISABLE_COMMAND &&
		verb !== "explain" &&
		verb !== "search"
	) {
		return null;
	}

	const query = hasTrailingSpace && tokens.length === 1 ? "" : tokens.slice(1).join(" ");
	const matched = matchTools(tools, query);
	if (matched.length === 0) {
		return null;
	}

	return matched.map((tool) => ({
		value: `${verb} ${tool.name}`,
		label: tool.name,
		description: firstLine(tool.description) || undefined,
	}));
}

/** CLI tool selection owns the initial loadout, ahead of project defaults. */
export function cliOwnsTools(argv: readonly string[]): boolean {
	return argv.some(arg => arg === "-t" || arg === "--tools" || arg.startsWith("--tools=") || arg === "--exclude-tools" || arg.startsWith("--exclude-tools=") || arg === "--no-tools" || arg.startsWith("--no-tools="));
}
