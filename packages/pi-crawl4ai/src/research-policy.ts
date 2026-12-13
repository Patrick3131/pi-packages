// Kept identical in the two independently installable research extensions.
// A cross-package test checks parity. No dependency on the toolkit runtime.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  ExtensionAPI,
  ExtensionContext,
  ToolDefinition,
} from "@earendil-works/pi-coding-agent";

type Definition = ToolDefinition<any, any, any>;

export interface ResearchToolSettings {
  optIn: ReadonlySet<string>;
}

export function readResearchToolSettings(value: unknown): ResearchToolSettings {
  const block = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
  const names = (list: unknown): Set<string> => new Set(
    Array.isArray(list)
      ? list.filter((name): name is string => typeof name === "string" && !!name.trim())
      : [],
  );
  return { optIn: names(block.optIn) };
}

const webResearchTools = new Set([
  "web_answer", "web_search_searxng", "crawl", "crawl_interact", "crawl_read", "reddit",
  "youtube_search", "youtube_video", "youtube_channel", "youtube_transcript",
]);

// SDK children receive their allowlist separately from the CLI. Require the
// child-only extension to opt in on this session's Pi event bus.
function isWebResearcher(pi: ExtensionAPI, ctx: ExtensionContext): boolean {
  if (ctx.hasUI) return false;
  const hasParent = !!ctx.sessionManager?.getHeader?.()?.parentSession;
  let claimed = false;
  pi.events?.emit("pi-research:web-researcher", (inRunner: boolean) => {
    claimed = hasParent || inRunner === true;
  });
  return claimed;
}

function preference(cwd: string, name: string): boolean | undefined {
  try {
    const data = JSON.parse(
      readFileSync(join(cwd, ".pi", "tools.json"), "utf8"),
    );
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      Object.entries(data).some(
        ([key, value]) => !key.trim() || typeof value !== "boolean",
      )
    )
      return false;
    return Object.hasOwn(data, name) ? data[name] : undefined;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT"
      ? undefined
      : false;
  }
}

export function permitted(name: string, ctx: ExtensionContext): boolean {
  return preference(ctx.cwd, name) !== false && presetAllows(name, ctx);
}

function presetAllows(name: string, ctx: ExtensionContext): boolean {
  const entry = ctx.sessionManager
    ?.getBranch?.()
    .slice()
    .reverse()
    .find((e) => e.type === "custom" && e.customType === "preset-state");
  if (entry?.type !== "custom") return true;
  const preset = entry.data as
    | { name?: string; tools?: string[] | null }
    | undefined;
  if (!preset?.name) return true;
  // Old preset records lack a tool list. Never infer permission from a stale declaration.
  if (preset.tools === undefined) return false;
  return (
    preset.tools === null ||
    (Array.isArray(preset.tools) &&
      preset.tools.some(
        (n) => n === name || n === "codemode" || n === "tool_search",
      ))
  );
}

export function researchRegistry(
  pi: ExtensionAPI,
  disabled: (name: string) => boolean,
): ExtensionAPI {
  const definitions: Definition[] = [];
  const argv = process.argv.slice(2);
  const selection = argv.flatMap((arg, i) => {
    const value =
      arg === "--tools" || arg === "-t"
        ? argv[i + 1]
        : arg.startsWith("--tools=")
          ? arg.slice(8)
          : undefined;
    return value?.split(",") ?? [];
  });
  const removed = new Set(
    selection.filter((n) => n.startsWith("-")).map((n) => n.slice(1)),
  );
  const modifiers = new Set(
    selection.filter((n) => n.startsWith("+")).map((n) => n.slice(1)),
  );
  const register = (tool: Definition, ctx?: ExtensionContext, researcher = false) => {
    const { name } = tool;
    const project = ctx && preference(ctx.cwd, name);
    // Host runtime APIs are not initialized during context-less factory loading.
    const settings = readResearchToolSettings(ctx
      ? (pi.getSettings?.() as { researchTools?: unknown } | undefined)?.researchTools
      : undefined);
    // The host still filters the agent's allowed tools. Only the two web
    // providers may change from default-off to enabled for this specialist.
    const pin = selection.includes(name) || modifiers.has(name) ||
      (researcher && webResearchTools.has(name));
    const optedIn =
      !!ctx && !ctx.sessionManager.getHeader?.()?.parentSession &&
      (project === true || settings.optIn.has(name));
    const needsConfirmation = name === "crawl_interact" && !researcher;
    const reason = disabled(name)
      ? "disabled by configuration"
      : removed.has(name)
        ? "excluded by CLI"
        : project === false
          ? "project denial or invalid tools.json"
          : researcher && ctx && !presetAllows(name, ctx)
            ? "blocked by the current preset"
            : needsConfirmation && ctx && !ctx.hasUI
              ? "requires interactive approval"
              : tool.defaultActive === false && !pin && !optedIn
                ? `requires opt-in: /tools enable ${name}`
                : undefined;
    const loader =
      ctx &&
      pi.getActiveTools().some((n) => n === "tool_search" || n === "codemode");
    const branch = ctx?.sessionManager.getBranch() ?? [];
    const preset = branch
      .slice()
      .reverse()
      .find((e) => e.type === "custom" && e.customType === "preset-state");
    const hasPreset =
      preset?.type === "custom" && (preset.data as { name?: string })?.name;
    const restored = branch.some(
      (e) =>
        e.type === "message" &&
        e.message.role === "system" &&
        (e.message.toolsAdded?.length || e.message.toolsRemoved?.length),
    );
    const fallback = ctx && !loader && !hasPreset && !restored;
    const exposure = reason
      ? "hidden"
      : pin || fallback
        ? needsConfirmation
          ? "model-only"
          : "direct"
        : "deferred";
    pi.registerTool({
      ...tool,
      exposure,
      // Re-registering a direct definition normally activates it. Preserve
      // the transcript or explicit job selection when changing exposure.
      defaultActive:
        (hasPreset || restored) && ctx
          ? false
          : pin || optedIn
            ? true
            : tool.defaultActive,
      description: reason
        ? "Unavailable (" + reason + "). " + tool.description
        : tool.description,
      async execute(id, args, signal, update, context) {
        signal?.throwIfAborted();
        if (reason || disabled(name) || (context && !permitted(name, context)))
          throw new Error(
            name + " is unavailable under the current research policy.",
          );
        if (
          needsConfirmation &&
          (!context?.hasUI ||
            !(await context.ui.confirm(
              "Allow browser interaction?",
              JSON.stringify(args),
            )))
        )
          throw new Error("Browser interaction requires approval.");
        return tool.execute(id, args, signal, update, context);
      },
    });
    return exposure;
  };
  // Pi refreshes definitions by name and applies its own CLI filters. Only switch
  // to direct when the session actually lacks a loader or has an explicit pin.
  function refresh(ctx: ExtensionContext) {
    const researcher = isWebResearcher(pi, ctx);
    const deferred = new Set<string>();
    for (const tool of definitions) {
      if (register(tool, ctx, researcher) === "deferred") deferred.add(tool.name);
    }
    const active = pi.getActiveTools();
    if (!active.includes("tool_search") && !active.includes("codemode")) return;
    if (!active.some((name) => deferred.has(name))) return;
    // Pi restores declarations across reloads, forks and tree navigation.
    // Keep actual native search loads on this branch, never legacy pins.
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type !== "message") continue;
      const message = entry.message;
      if (message.role !== "toolResult" || message.toolName !== "tool_search" || message.isError) continue;
      const loaded = (message.details as { loaded?: unknown } | undefined)?.loaded;
      if (Array.isArray(loaded)) for (const name of loaded) deferred.delete(name);
    }
    const next = active.filter((name) => !deferred.has(name));
    if (next.length !== active.length) pi.setActiveTools(next);
  }
  pi.on("session_start", (_event, ctx) => refresh(ctx));
  pi.on("session_tree", (_event, ctx) => refresh(ctx));
  return Object.assign(Object.create(pi), {
    registerTool(tool: Definition) {
      definitions.push(tool);
      register(tool);
    },
  });
}
