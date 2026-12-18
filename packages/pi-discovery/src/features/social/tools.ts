import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { isSocialEnabledByEnv } from "../../config.js";
import { piResult } from "../../result.js";
import type { SocialPostParams, SocialProfileParams, SocialProfilePostsParams, SocialScanParams } from "../../../../melon-data/src/social/types.js";
import * as operations from "../../../../melon-data/src/social/operations.js";
import { socialProfileDefinition, socialProfilePostsDefinition, socialPostDefinition } from "../../../../melon-data/src/social/definitions.js";
export { socialProfileDefinition, socialProfilePostsDefinition, socialPostDefinition } from "../../../../melon-data/src/social/definitions.js";

export async function executeSocialProfile(params: Parameters<typeof operations.executeSocialProfile>[0], signal?: AbortSignal) {
  return piResult(await operations.executeSocialProfile(params, { signal }));
}

export async function executeSocialProfilePosts(params: Parameters<typeof operations.executeSocialProfilePosts>[0], signal?: AbortSignal) {
  return piResult(await operations.executeSocialProfilePosts(params, { signal }));
}

export async function executeSocialPost(params: Parameters<typeof operations.executeSocialPost>[0], signal?: AbortSignal) {
  return piResult(await operations.executeSocialPost(params, { signal }));
}

export function registerSocial(pi: ExtensionAPI): void {
  const defaultActive = isSocialEnabledByEnv();
  pi.registerTool({
    ...socialProfileDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeSocialProfile(params as unknown as SocialProfileParams, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
  pi.registerTool({
    ...socialProfilePostsDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeSocialProfilePosts(params as unknown as SocialProfilePostsParams | SocialScanParams, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
  pi.registerTool({
    ...socialPostDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeSocialPost(params as unknown as SocialPostParams, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
}
