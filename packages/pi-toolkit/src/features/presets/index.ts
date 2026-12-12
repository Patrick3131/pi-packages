/**
 * Named job presets for model, thinking level, tools, and extra instructions.
 *
 * Config files (merged, project name replaces the whole global preset):
 * - ~/.pi/agent/presets.json
 * - <cwd>/.pi/presets.json
 *
 * Usage:
 * - `pi --preset plan`
 * - `/preset` picker
 * - `/preset implement`
 * - `Ctrl+Shift+U` cycle
 */

import type { Api, Model } from "@earendil-works/pi-ai";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";
import { Key } from "@earendil-works/pi-tui";

import { type PickerItem, searchablePicker } from "../../shared/searchable-picker.js";

import { isDeclaredSwitch } from "../tools/format.js";
import { cliOwnsTools } from "../tools/args.js";
import { getProjectToolsPath, readProjectToolsConfig, resolveProjectTools } from "../tools/project-config.js";

import { getPresetConfigPaths, loadPresetsFromPaths } from "./config.js";
import { setPresetRuntime } from "./registry.js";
import { resolvePresetToolNames } from "./resolve-tools.js";
import type { Preset, PresetsConfig } from "./types.js";

interface OriginalState {
	model: Model<Api> | undefined;
	thinkingLevel: "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
	tools: string[];
}

/**
 * Session entry `pi-presets` writes whenever the active preset changes.
 * `pi-tools` reads it to avoid re-applying `.pi/tools.json` over a preset.
 */
export const PRESET_STATE_ENTRY_TYPE = "preset-state";

export default function presetExtension(pi: ExtensionAPI) {
	let startupBlocked = false;
	let presets: PresetsConfig = {};
	let activePresetName: string | undefined;
	let activePreset: Preset | undefined;
	let originalState: OriginalState | undefined;

	// Publish a narrow runtime so another feature (inline actions) can apply a
	// preset without importing this module's state. Cleared again on shutdown.
	setPresetRuntime({
		names: () => Object.keys(presets),
		allows: name => !startupBlocked && (!activePreset?.tools || activePreset.tools.includes(name)),
		apply: async (name, ctx) => {
			const preset = presets[name];
			if (!preset) {
				return false;
			}
			const applied = await applyPreset(name, preset, ctx);
			updateStatus(ctx);
			return applied;
		},
	});

	pi.registerFlag("preset", {
		description: "Preset configuration to use",
		type: "string",
	});

	async function applyPreset(name: string, preset: Preset, ctx: ExtensionContext): Promise<boolean> {
		const fail = (why: string) => {
			ctx.ui.notify(`Preset "${name}" rejected. ${why}`, "error");
			return false;
		};
		const catalog = pi.getAllTools().filter(t => t.exposure !== "hidden").map(t => t.name);
		const selection = preset.tools && resolvePresetToolNames({ requested: preset.tools, allToolNames: catalog });
		if (selection && (!selection.valid.length || selection.unknown.length))
			return fail("Unknown or unavailable tools: " + (selection.unknown.join(", ") || "(empty selection)"));
		// A loader already delegates access. Saved presets must not preload
		// deferred schemas alongside it. Closed specialist lists stay exact.
		if (selection?.valid.some(n => n === "codemode" || n === "tool_search")) {
			const deferred = new Set(pi.getAllTools().filter(t => t.exposure === "deferred").map(t => t.name));
			selection.valid = selection.valid.filter(n => !deferred.has(n));
		}
		const previous = { model: ctx.model, thinkingLevel: pi.getThinkingLevel(), tools: pi.getActiveTools() };
		const model = preset.provider && preset.model ? ctx.modelRegistry.find(preset.provider, preset.model) : undefined;
		if ((preset.provider || preset.model) && !model) return fail("Model unavailable.");
		if (selection) {
			pi.setActiveTools(selection.valid);
			const actual = pi.getActiveTools();
			if (actual.length !== selection.valid.length || selection.valid.some(n => !actual.includes(n))) {
				pi.setActiveTools(previous.tools);
				return fail("Host refused the requested tool selection.");
			}
		}
		try {
			if (model && !await pi.setModel(model)) throw new Error();
			if (preset.thinkingLevel) pi.setThinkingLevel(preset.thinkingLevel);
		} catch {
			if (selection) pi.setActiveTools(previous.tools);
			if (model && previous.model) await pi.setModel(previous.model);
			pi.setThinkingLevel(previous.thinkingLevel);
			return fail("Could not switch model or thinking level.");
		}
		originalState ??= previous;
		startupBlocked = false;
		activePresetName = name;
		activePreset = preset;
		recordPresetState();
		return true;
	}

	/**
	 * Record the active preset in the session so a resume can restore it and so
	 * other extensions can tell that a preset owns the tool set. `null` means no
	 * preset is active; `pi-tools` watches this entry instead of re-applying
	 * `.pi/tools.json` over an explicit preset.
	 */
	function recordPresetState(): void {
		pi.appendEntry(PRESET_STATE_ENTRY_TYPE, activePresetName ? {
			name: activePresetName, tools: activePreset?.tools ?? null,
			original: originalState && {
				tools: originalState.tools, thinkingLevel: originalState.thinkingLevel,
				provider: originalState.model?.provider, model: originalState.model?.id,
			},
		} : { name: null });
	}

	function buildPresetDescription(preset: Preset): string {
		const parts: string[] = [];
		if (preset.provider && preset.model) parts.push(`${preset.provider}/${preset.model}`);
		if (preset.thinkingLevel) parts.push(`thinking:${preset.thinkingLevel}`);
		if (preset.tools) parts.push(`tools:${preset.tools.join(",")}`);
		if (preset.instructions) {
			const truncated =
				preset.instructions.length > 30 ? `${preset.instructions.slice(0, 27)}...` : preset.instructions;
			parts.push(`"${truncated}"`);
		}
		return parts.join(" | ");
	}

	async function restoreOriginalState(ctx: ExtensionContext): Promise<void> {
		const catalog = pi.getAllTools().filter(t => t.exposure !== "hidden");
		const known = catalog.map(t => t.name);
		let restored = (originalState?.tools ?? pi.getActiveTools()).filter(n => known.includes(n));
		// Old preset snapshots can contain the same eager pins as tools.json.
		// Only native loads from this branch may survive alongside a loader.
		if (restored.some(n => n === "codemode" || n === "tool_search")) {
			const deferred = new Set(catalog.filter(t => t.exposure === "deferred").map(t => t.name));
			for (const entry of ctx.sessionManager.getBranch()) {
				if (entry.type !== "message") continue;
				const message = entry.message;
				if (message.role !== "toolResult" || message.toolName !== "tool_search" || message.isError) continue;
				const loaded = (message.details as { loaded?: unknown } | undefined)?.loaded;
				if (Array.isArray(loaded)) for (const name of loaded) deferred.delete(name);
			}
			restored = restored.filter(n => !deferred.has(n));
		}
		if (!ctx.sessionManager.getHeader?.()?.parentSession && !cliOwnsTools(process.argv.slice(2))) {
			const config = readProjectToolsConfig(getProjectToolsPath(ctx.cwd, CONFIG_DIR_NAME));
			if (config.status === "invalid") ctx.ui.notify("Invalid tools.json. Restoring branch selection only.", "warning");
			if (config.status === "ok") restored = resolveProjectTools(restored, catalog.filter(isDeclaredSwitch).map(t => t.name), config.tools);
		}
		if (originalState?.model && !await pi.setModel(originalState.model)) {
			ctx.ui.notify("Original model unavailable. Preset retained.", "error");
			return;
		}
		if (originalState) pi.setThinkingLevel(originalState.thinkingLevel);
		pi.setActiveTools(restored);
		startupBlocked = false;
		activePresetName = undefined;
		activePreset = undefined;
		originalState = undefined;
		recordPresetState();
		ctx.ui.notify("Preset cleared, defaults restored", "info");
		updateStatus(ctx);
	}

	async function showPresetSelector(ctx: ExtensionContext): Promise<void> {
		const presetNames = Object.keys(presets);
		if (presetNames.length === 0) {
			const paths = getPresetConfigPaths(ctx.cwd, getAgentDir(), CONFIG_DIR_NAME);
			ctx.ui.notify(`No presets defined. Add presets to ${paths.globalPath} or ${paths.projectPath}`, "warning");
			return;
		}

		const items: PickerItem[] = presetNames.map((name) => ({
			value: name,
			label: name,
			description: buildPresetDescription(presets[name]),
			current: name === activePresetName,
		}));
		items.push({
			value: "(none)",
			label: "(none)",
			description: "Clear active preset, restore defaults",
		});

		const result = await searchablePicker(ctx, { title: "Select Preset", items });


		if (!result) return;
		if (result === "(none)") {
			await restoreOriginalState(ctx);
			return;
		}

		const preset = presets[result];
		if (preset) {
			if (!await applyPreset(result, preset, ctx)) return;
			ctx.ui.notify(`Preset "${result}" activated`, "info");
			updateStatus(ctx);
		}
	}

	function updateStatus(ctx: ExtensionContext) {
		if (activePresetName) {
			ctx.ui.setStatus("preset", ctx.ui.theme.fg("accent", `preset:${activePresetName}`));
		} else {
			ctx.ui.setStatus("preset", undefined);
		}
	}

	async function cyclePreset(ctx: ExtensionContext): Promise<void> {
		const presetNames = Object.keys(presets).sort();
		if (presetNames.length === 0) {
			const paths = getPresetConfigPaths(ctx.cwd, getAgentDir(), CONFIG_DIR_NAME);
			ctx.ui.notify(`No presets defined. Add presets to ${paths.globalPath} or ${paths.projectPath}`, "warning");
			return;
		}

		const cycleList = ["(none)", ...presetNames];
		const currentName = activePresetName ?? "(none)";
		const currentIndex = cycleList.indexOf(currentName);
		const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % cycleList.length;
		const nextName = cycleList[nextIndex];

		if (nextName === "(none)") {
			await restoreOriginalState(ctx);
			return;
		}

		const preset = presets[nextName];
		if (!preset) return;
		if (!await applyPreset(nextName, preset, ctx)) return;
		ctx.ui.notify(`Preset "${nextName}" activated`, "info");
		updateStatus(ctx);
	}

	pi.registerShortcut(Key.ctrlShift("u"), {
		description: "Cycle presets",
		handler: async (ctx) => {
			await cyclePreset(ctx);
		},
	});

	pi.registerCommand("preset", {
		description: "Switch preset configuration",
		handler: async (args, ctx) => {
			if (args?.trim()) {
				const name = args.trim();
				if (name === "(none)") return restoreOriginalState(ctx);
				const preset = presets[name];
				if (!preset) {
					const available = Object.keys(presets).join(", ") || "(none defined)";
					ctx.ui.notify(`Unknown preset "${name}". Available: ${available}`, "error");
					return;
				}
				if (!await applyPreset(name, preset, ctx)) return;
				ctx.ui.notify(`Preset "${name}" activated`, "info");
				updateStatus(ctx);
				return;
			}
			await showPresetSelector(ctx);
		},
	});

	pi.on("tool_call", (event) => {
		if (startupBlocked) return { block: true, reason: "Invalid startup preset." };
		if (!activePreset?.tools || activePreset.tools.includes(event.toolName)) return;
		const indirect = pi.getAllTools().find(t => t.name === event.toolName)?.exposure;
		if ((indirect === "deferred" || indirect === "codemode") &&
			activePreset.tools.some(n => n === "codemode" || n === "tool_search")) return;
		return { block: true, reason: "Tool excluded by the current preset." };
	});

	pi.on("before_agent_start", async (event) => {
		if (startupBlocked) pi.setActiveTools([]);
		else if (activePreset?.tools) {
			const allowed = activePreset.tools;
			const current = pi.getActiveTools();
			const indirect = new Set(pi.getAllTools().filter(t => t.exposure === "deferred" || t.exposure === "codemode").map(t => t.name));
			const filtered = current.filter(n => allowed.includes(n) || (indirect.has(n) && allowed.some(t => t === "tool_search" || t === "codemode")));
			if (filtered.length !== current.length) pi.setActiveTools(filtered);
		}
		if (activePreset?.instructions) {
			return { systemPrompt: `${event.systemPrompt}\n\n${activePreset.instructions}` };
		}
	});

	pi.on("session_start", async (_event, ctx) => {
		const paths = getPresetConfigPaths(ctx.cwd, getAgentDir(), CONFIG_DIR_NAME);
		presets = loadPresetsFromPaths(paths.globalPath, paths.projectPath);

		restoreBranch(ctx);
		const presetFlag = pi.getFlag("preset");
		if (typeof presetFlag === "string" && presetFlag) {
			const preset = presets[presetFlag];
			if (!preset || !await applyPreset(presetFlag, preset, ctx)) {
				// A failed CLI restriction must never start an unrestricted run.
				ctx.ui.notify("Requested startup preset is unavailable.", "error");
				pi.setActiveTools([]);
				startupBlocked = true;
			}
		}
		updateStatus(ctx);
	});

	function restoreBranch(ctx: ExtensionContext) {
		startupBlocked = false;
		const entry = ctx.sessionManager.getBranch().slice().reverse().find(e => e.type === "custom" && e.customType === PRESET_STATE_ENTRY_TYPE);
		const state = entry?.type === "custom" ? entry.data as {
			name?: string; original?: { tools: string[]; thinkingLevel: OriginalState["thinkingLevel"]; provider?: string; model?: string };
		} : undefined;
		activePresetName = state?.name ?? undefined;
		activePreset = state?.name ? presets[state.name] : undefined;
		const original = state?.original;
		originalState = original && Array.isArray(original.tools) ? {
			tools: original.tools, thinkingLevel: original.thinkingLevel,
			model: original.provider && original.model ? ctx.modelRegistry.find(original.provider, original.model) : undefined,
		} : undefined;
		if (activePresetName && !activePreset) {
			startupBlocked = true;
			ctx.ui.notify("Recorded preset unavailable. Select or clear the preset.", "error");
		}
		updateStatus(ctx);
	}
	pi.on("session_tree", (_event, ctx) => restoreBranch(ctx));

	pi.on("turn_start", async () => {
		if (activePreset && activePresetName) {
			recordPresetState();
		}
	});

	pi.on("session_shutdown", async () => {
		setPresetRuntime(undefined);
	});
}
