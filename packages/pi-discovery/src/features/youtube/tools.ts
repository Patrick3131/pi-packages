import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { isYoutubeEnabledByEnv } from "../../config.js";
import { piResult } from "../../result.js";
import type { YoutubeChannelParams, YoutubeSearchParams, YoutubeTranscriptParams, YoutubeVideoParams } from "../../../../melon-data/src/youtube/types.js";
import * as operations from "../../../../melon-data/src/youtube/operations.js";
import {
  youtubeChannelDefinition,
  youtubeSearchDefinition,
  youtubeTranscriptDefinition,
  youtubeVideoDefinition,
} from "../../../../melon-data/src/youtube/definitions.js";
export {
  youtubeChannelDefinition,
  youtubeSearchDefinition,
  youtubeTranscriptDefinition,
  youtubeVideoDefinition,
} from "../../../../melon-data/src/youtube/definitions.js";

export async function executeYoutubeSearch(params: Parameters<typeof operations.executeYoutubeSearch>[0], signal?: AbortSignal) {
  return piResult(await operations.executeYoutubeSearch(params, { signal }));
}

export async function executeYoutubeTranscript(params: Parameters<typeof operations.executeYoutubeTranscript>[0], signal?: AbortSignal) {
  return piResult(await operations.executeYoutubeTranscript(params, { signal }));
}

export async function executeYoutubeChannel(params: Parameters<typeof operations.executeYoutubeChannel>[0], signal?: AbortSignal) {
  return piResult(await operations.executeYoutubeChannel(params, { signal }));
}

export async function executeYoutubeVideo(params: Parameters<typeof operations.executeYoutubeVideo>[0], signal?: AbortSignal) {
  return piResult(await operations.executeYoutubeVideo(params, { signal }));
}

export function registerYoutube(pi: ExtensionAPI): void {
  const defaultActive = isYoutubeEnabledByEnv();
  pi.registerTool({
    ...youtubeSearchDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeYoutubeSearch(params as unknown as YoutubeSearchParams, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
  pi.registerTool({
    ...youtubeTranscriptDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeYoutubeTranscript(
        params as unknown as YoutubeTranscriptParams,
        signal,
      ),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
  pi.registerTool({
    ...youtubeVideoDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeYoutubeVideo(params as unknown as YoutubeVideoParams, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
  pi.registerTool({
    ...youtubeChannelDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeYoutubeChannel(params as unknown as YoutubeChannelParams, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
}
