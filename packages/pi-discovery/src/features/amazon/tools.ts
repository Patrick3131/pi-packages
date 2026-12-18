import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { isAmazonEnabledByEnv } from "../../config.js";
import { piResult } from "../../result.js";
import type { AmazonNewReleasesParams, AmazonProductParams, AmazonSearchParams } from "../../../../melon-data/src/amazon/types.js";
import * as operations from "../../../../melon-data/src/amazon/operations.js";
import {
  amazonNewReleasesDefinition,
  amazonProductDefinition,
  amazonSearchDefinition,
} from "../../../../melon-data/src/amazon/definitions.js";
export {
  amazonNewReleasesDefinition,
  amazonProductDefinition,
  amazonSearchDefinition,
} from "../../../../melon-data/src/amazon/definitions.js";

export async function executeAmazonNewReleases(params: Parameters<typeof operations.executeAmazonNewReleases>[0], signal?: AbortSignal) {
  return piResult(await operations.executeAmazonNewReleases(params, { signal }));
}

export async function executeAmazonSearch(params: Parameters<typeof operations.executeAmazonSearch>[0], signal?: AbortSignal) {
  return piResult(await operations.executeAmazonSearch(params, { signal }));
}

export async function executeAmazonProduct(params: Parameters<typeof operations.executeAmazonProduct>[0], signal?: AbortSignal) {
  return piResult(await operations.executeAmazonProduct(params, { signal }));
}

export function registerAmazon(pi: ExtensionAPI): void {
  const defaultActive = isAmazonEnabledByEnv();
  pi.registerTool({
    ...amazonNewReleasesDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeAmazonNewReleases(
        params as unknown as AmazonNewReleasesParams,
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
    ...amazonSearchDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeAmazonSearch(params as unknown as AmazonSearchParams, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
  pi.registerTool({
    ...amazonProductDefinition,
    defaultActive,
    execute: async (_id, params, signal) =>
      executeAmazonProduct(params as unknown as AmazonProductParams, signal),
    renderResult(result, { expanded }) {
      const text = result.content
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      return new Text(expanded ? text : text.split("\n")[0], 0, 0);
    },
  });
}
