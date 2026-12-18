import { successResult } from "../result.js";
import type { YoutubeClientOptions } from "./types.js";
import { YoutubeClientError } from "./errors.js";
import {
  formatYoutubeChannel,
  formatYoutubeSearch,
  formatYoutubeTranscript,
  formatYoutubeVideo,
} from "./format.js";
import {
  YOUTUBE_NOT_FOUND_CODES,
  type YoutubeChannelParams,
  type YoutubeSearchParams,
  type YoutubeTranscriptParams,
  type YoutubeResultEnvelope,
  type YoutubeVideoParams,
} from "./types.js";
import {
  getYoutubeChannel,
  getYoutubeTranscript,
  getYoutubeVideo,
  searchYoutube,
} from "./client.js";

function failureText(
  error: YoutubeClientError,
  status: "not_found" | "error",
  kind: "transcript" | "channel" | "video",
): string {
  if (error.code === "metadata_unavailable")
    return "YouTube video metadata is unavailable on the server: the Data API key is missing, revoked, forbidden or its daily quota is exhausted. This is not a video-based retry signal; search, channel and transcript stay available.";
  if (status === "not_found" && kind === "video")
    return "No public video metadata was found for this id. It may be private, deleted or region-blocked; this is not a retry signal.";
  if (status === "not_found" && kind === "channel")
    return "No public channel was found for this selector. This is not a retry signal; check the channel id, handle or URL.";
  if (status === "not_found")
    return `No public transcript is available for this video (${error.serverCode}). This is not a retry signal and is not proof that the video is private.`;
  if (error.code === "disabled")
    return "YouTube acquisition is disabled by the server gate.";
  if (error.code === "queue_full")
    return "YouTube acquisition capacity is full; this client does not retry.";
  if (error.code === "blocked")
    return `YouTube acquisition was blocked by the provider or proxy (${error.serverCode ?? "blocked"}). This client does not retry.`;
  if (error.code === "timeout")
    return "YouTube acquisition exceeded the server deadline.";
  if (error.code === "malformed")
    return "The YouTube endpoint returned a malformed success response.";
  if (error.code === "transport")
    return "The YouTube endpoint could not be reached.";
  return `YouTube request failed (${error.code}).`;
}

export function youtubeFailure(
  error: YoutubeClientError,
  kind: "transcript" | "channel" | "video" = "transcript",
) {
  const status = YOUTUBE_NOT_FOUND_CODES.has(error.serverCode ?? "")
    ? "not_found"
    : "error";
  const suffix = [
    error.serverCode ? `Server code: ${error.serverCode}.` : "",
    error.reason ? `Reason: ${error.reason}.` : "",
    error.retryAfterMs
      ? `Advisory retry after ${Math.ceil(error.retryAfterMs / 1000)} s; this client does not retry or wait.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const text = failureText(error, status, kind);
  const details: YoutubeResultEnvelope<never> = {
    status,
    error: {
      code: error.code,
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(error.serverCode === undefined
        ? {}
        : { serverCode: error.serverCode }),
      ...(error.requestId === undefined ? {} : { requestId: error.requestId }),
      ...(error.retryAfterMs === undefined
        ? {}
        : { retryAfterMs: error.retryAfterMs }),
      ...(error.reason === undefined ? {} : { reason: error.reason }),
    },
  };
  return {
    isError: status === "error",
    text: [text, suffix].filter(Boolean).join(" "),
    details,
  };
}

/** One single-page search. */
export async function executeYoutubeSearch(
  params: YoutubeSearchParams,
  options: YoutubeClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    return successResult(
      formatYoutubeSearch(await searchYoutube(params, options)),
    );
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof YoutubeClientError)) throw error;
    return youtubeFailure(error);
  }
}

/** One exact transcript query. */
export async function executeYoutubeTranscript(
  params: YoutubeTranscriptParams,
  options: YoutubeClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    return successResult(
      formatYoutubeTranscript(
        await getYoutubeTranscript(params, options),
        params.language,
      ),
    );
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof YoutubeClientError)) throw error;
    return youtubeFailure(error);
  }
}

/** One channel page; transcripts are intentionally never fetched here. */
export async function executeYoutubeChannel(
  params: YoutubeChannelParams,
  options: YoutubeClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    return successResult(
      formatYoutubeChannel(await getYoutubeChannel(params, options)),
    );
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof YoutubeClientError)) throw error;
    return youtubeFailure(error, "channel");
  }
}

/** One keyed Data API metadata read; never comments and never a transcript. */
export async function executeYoutubeVideo(
  params: YoutubeVideoParams,
  options: YoutubeClientOptions = {},
) {
  options.signal?.throwIfAborted();
  try {
    return successResult(
      formatYoutubeVideo(await getYoutubeVideo(params, options)),
    );
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof YoutubeClientError)) throw error;
    return youtubeFailure(error, "video");
  }
}
