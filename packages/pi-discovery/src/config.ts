import { environment } from "../../melon-data/src/config.js";
export * from "../../melon-data/src/config.js";

export function isSearxngEnabledByEnv(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const value = env.DISCOVERY_WEB_SEARCH_ENABLED?.trim();
  return value === "1" || value?.toLowerCase() === "true";
}

export function isWebAnswerEnabledByEnv(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const value = env.DISCOVERY_WEB_ANSWER_ENABLED?.trim();
  return value === "1" || value?.toLowerCase() === "true";
}

export function liveEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.DISCOVERY_LIVE === "1";
}

export function isAdLibraryEnabledByEnv(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return ["1", "true"].includes(
    env.DISCOVERY_AD_LIBRARY_ENABLED?.trim().toLowerCase() ?? "",
  );
}

export function isSocialEnabledByEnv(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return ["1", "true"].includes(
    env.DISCOVERY_SOCIAL_ENABLED?.trim().toLowerCase() ?? "",
  );
}

export function isYoutubeEnabledByEnv(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const value = env.DISCOVERY_YOUTUBE_ENABLED?.trim().toLowerCase();
  return (
    value === undefined ||
    value === "" ||
    !["0", "false", "off", "no"].includes(value)
  );
}

export function isAmazonEnabledByEnv(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return ["1", "true"].includes(
    env.DISCOVERY_AMAZON_ENABLED?.trim().toLowerCase() ?? "",
  );
}

export function researchDisabled(name: string): boolean {
  const family = name.startsWith("web_search") ? "WEB_SEARCH" :
    name === "web_answer" || name === "ad_library" ? name.toUpperCase() : name.split("_")[0].toUpperCase();
  const flag = environment()[`DISCOVERY_${family}_ENABLED`]?.trim().toLowerCase();
  return !!flag && !["1", "true", "yes", "on"].includes(flag);
}
