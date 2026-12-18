import { successResult } from "../result.js";
import type { SocialClientOptions } from "./types.js";
import { SocialClientError } from "./errors.js";
import { formatSocialPost, formatSocialProfile, formatSocialProfilePosts, formatSocialScan } from "./format.js";
import {
  SOCIAL_POST_NOT_FOUND,
  SOCIAL_PROFILE_NOT_FOUND,
  SOCIAL_SCAN_NOT_FOUND,
  type SocialScanParams,
  type SocialPostParams,
  type SocialProfileParams,
  type SocialProfilePostsParams,
  type SocialResultEnvelope,
} from "./types.js";
import { getSocialPost, getSocialProfile, getSocialProfilePosts, getSocialScan } from "./client.js";

export function socialFailure(
  error: SocialClientError,
  notFoundCode: string,
  noun: string,
) {
  const status = error.serverCode === notFoundCode ? "not_found" : "error";
  const missing = noun === "scan"
    ? `Unknown or expired scan (${error.serverCode}).`
    : `No public ${noun} found (${error.serverCode}). This is not evidence that the account is private or that the record is absent on every platform.`;
  const text =
    status === "not_found"
      ? missing
      : [
          error.message,
          error.serverCode ? `Server code: ${error.serverCode}.` : "",
          error.reason ? `Reason: ${error.reason}.` : "",
          error.retryAfterMs
            ? `Advisory retry after ${Math.ceil(error.retryAfterMs / 1000)} s; this client does not retry or wait.`
            : "",
        ]
          .filter(Boolean)
          .join(" ");
  const details: SocialResultEnvelope<never> = {
    status,
    error: {
      code: error.code,
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(error.serverCode === undefined ? {} : { serverCode: error.serverCode }),
      ...(error.requestId === undefined ? {} : { requestId: error.requestId }),
      ...(error.retryAfterMs === undefined
        ? {}
        : { retryAfterMs: error.retryAfterMs }),
      ...(error.reason === undefined ? {} : { reason: error.reason }),
    },
  };
  return {
    isError: true,
    text,
    details,
  };
}

/** One profile query. */
export async function executeSocialProfile(
  params: SocialProfileParams,
  options: SocialClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    return successResult(formatSocialProfile(await getSocialProfile(params, options)));
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof SocialClientError)) throw error;
    return socialFailure(error, SOCIAL_PROFILE_NOT_FOUND, "profile");
  }
}

/** Profile plus a bounded hydrated sample. */
export async function executeSocialProfilePosts(
  params: SocialProfilePostsParams | SocialScanParams,
  options: SocialClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    if ("scan_id" in params)
      return successResult(formatSocialScan(await getSocialScan(params, options)));
    return successResult(
      formatSocialProfilePosts(await getSocialProfilePosts(params, options)),
    );
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof SocialClientError)) throw error;
    return "scan_id" in params ? socialFailure(error, SOCIAL_SCAN_NOT_FOUND, "scan")
      : socialFailure(error, SOCIAL_PROFILE_NOT_FOUND, "profile");
  }
}

/** One exact post query. */
export async function executeSocialPost(
  params: SocialPostParams,
  options: SocialClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    return successResult(formatSocialPost(await getSocialPost(params, options)));
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof SocialClientError)) throw error;
    return socialFailure(error, SOCIAL_POST_NOT_FOUND, "post");
  }
}
