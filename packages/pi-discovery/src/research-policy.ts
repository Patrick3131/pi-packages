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
  if (preference(ctx.cwd, name) === false) return false;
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
  const register = (tool: Definition, ctx?: ExtensionContext) => {
    const { name } = tool;
    const project = ctx && preference(ctx.cwd, name);
    // A project may authorize a provider, but only a named CLI tool pins it.
    const pin = selection.includes(name) || modifiers.has(name);
    const optedIn =
      project === true && !ctx?.sessionManager.getHeader?.()?.parentSession;
    const interaction = name === "crawl_interact";
    const reason = removed.has(name)
      ? "excluded by CLI"
      : disabled(name)
        ? "disabled by environment"
        : project === false
          ? "project denial or invalid tools.json"
          : interaction && ctx && !ctx.hasUI
            ? "requires interactive approval"
            : tool.defaultActive === false && !pin && !optedIn
              ? "requires explicit provider opt-in"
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
        ? interaction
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
          interaction &&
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
    const deferred = new Set<string>();
    for (const tool of definitions) {
      if (register(tool, ctx) === "deferred") deferred.add(tool.name);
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
