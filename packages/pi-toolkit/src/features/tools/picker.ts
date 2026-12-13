import type { PickerItem } from "../../shared/searchable-picker.js";
import {
	formatToolDetails,
	hiddenToolReason,
	formatToolSummary,
	isDeclaredSwitch,
	isIndirectlyReachable,
	type ToolLike,
} from "./format.js";

export const OPT_IN_SECTION_VALUE = "__opt_in_tools__";
export const OPT_IN_SECTION_LABEL = "Not enabled — opt-in available";

export const INDIRECT_SECTION_VALUE = "__indirect_tools__";
export const INDIRECT_SECTION_LABEL = "Reachable via tool_search / codemode";

export interface ToolPickerRowsOptions {
	enabledTools: ReadonlySet<string>;
	detailsMode?: boolean;
}

/** The one-line preview or expanded details for a tool row. */
export function formatPickerToolDescription(tool: ToolLike, options: ToolPickerRowsOptions): string {
	const hidden = hiddenToolReason(tool);
	return options.detailsMode
		? formatToolDetails(tool, { enabled: options.enabledTools.has(tool.name) })
		: hidden?.command
			? `${hidden.command} — then /reload or start a new session — ${formatToolSummary({ ...tool, description: tool.description.slice(tool.description.indexOf("). ") + 3) })}`
			: formatToolSummary(tool);
}

/**
 * Build the picker rows from Pi's catalog.
 *
 * Declared-switch tools are the only rows with a working on/off decision.
 * `deferred` and `codemode` tools are reachable without being declared, so they
 * appear in a read-only section: the overview is complete, but Enter/Space
 * cannot promise a toggle Pi would ignore. Hidden opt-ins get separate read-only
 * rows; other hidden tools are counted in the subtitle.
 */
export function buildToolPickerRows(
	tools: readonly ToolLike[],
	options: ToolPickerRowsOptions,
): PickerItem[] {
	const rows: PickerItem[] = tools
		.filter(isDeclaredSwitch)
		.map((tool) => ({
			value: tool.name,
			label: tool.name,
			description: formatPickerToolDescription(tool, options),
			current: options.enabledTools.has(tool.name),
		}));

	const indirect = tools.filter(isIndirectlyReachable);
	if (indirect.length > 0) rows.push({
		value: INDIRECT_SECTION_VALUE,
		label: INDIRECT_SECTION_LABEL,
		kind: "header",
	});
	for (const tool of indirect) {
		rows.push({
			value: tool.name,
			label: tool.name,
			badge: options.enabledTools.has(tool.name) ? "loaded" : tool.exposure ?? "indirect",
			description: formatPickerToolDescription(tool, options),
			selectable: false,
		});
	}
	const optIns = tools.filter(tool => hiddenToolReason(tool)?.kind === "opt-in");
	if (optIns.length) rows.push({ value: OPT_IN_SECTION_VALUE, label: OPT_IN_SECTION_LABEL, kind: "header" });
	for (const tool of optIns) rows.push({
		value: tool.name,
		label: tool.name,
		badge: "not enabled",
		description: formatPickerToolDescription(tool, options),
		selectable: false,
	});
	return rows;
}
