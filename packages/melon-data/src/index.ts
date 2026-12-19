/** Supported harness-neutral clients. Consumers inject config, cwd and cancellation. */
export { searchSearxng } from "./web-search/client.js";
export type {
  SearxngSearchParams,
  SearxngSearchDetails,
} from "./web-search/types.js";
export {
  executeCrawl,
  buildDeepCrawlStrategy,
  CrawlValidationError,
} from "./crawl/crawlCore.js";
export { executeCrawlRead } from "./crawl/crawlReadCore.js";
export type { CrawlReadParams } from "./crawl/crawlReadCore.js";
export type { CrawlToolParams } from "./crawl/types.js";
export type { Crawl4AIConfig } from "./crawl/config.js";

export { searxngToolDefinition } from "./web-search/definitions.js";
export { crawlToolDefinition } from "./crawl/crawlToolDefinition.js";
export { crawlReadToolDefinition } from "./crawl/crawlReadToolDefinition.js";

export { listCrawlSessions } from "./crawl/cleanup.js";

export {
  CrawlEvidenceSchema,
  PageEvidenceSchema,
  EvidenceViewSchema,
} from "./crawl/evidence.js";
export type {
  CrawlEvidence,
  PageEvidence,
} from "./crawl/evidence.js";
export { CrawlOperationError } from "./crawl/http.js";

export { executeCrawlInteract } from "./crawl/crawlCapabilities.js";
export type {
  CrawlInteractParams,
  CrawlAction,
  CardExtractionSchema,
} from "./crawl/crawlCapabilities.js";
export { crawlInteractToolDefinition } from "./crawl/crawlInteractToolDefinition.js";

export {
  ReadEvidenceSchema,
  SourceRangeSchema,
} from "./crawl/evidence.js";
export type { ReadEvidence } from "./crawl/evidence.js";

export type {
  CrawlExecutionOptions,
  CrawlExecutionResult,
  CrawlAcquisitionProgress,
} from "./crawl/crawlCore.js";
export { ManifestMetadataSchema } from "./crawl/evidence.js";
export type { ManifestMetadata } from "./crawl/evidence.js";
export type {
  CrawlFailureData,
  CrawlPhase,
  CrawlErrorCategory,
} from "./crawl/http.js";

export {
  askWeb,
  formatWebAnswer,
  WebAnswerClientError,
} from "./web-answer/client.js";
export type {
  WebAnswerParams,
  WebAnswerOptions,
  WebAnswerResult,
  WebAnswerDetails,
  WebAnswerErrorCode,
} from "./web-answer/client.js";
export { webAnswerToolDefinition } from "./web-answer/definitions.js";

export {
  searchAdLibrary,
  adsForAdvertiser,
  formatAdLibrary,
  AdLibraryClientError,
} from "./ad-library/platforms/meta/client.js";
export type {
  AdLibraryParams,
  AdLibraryOptions,
  AdLibraryResult,
} from "./ad-library/platforms/meta/client.js";

export type {
  AdLibraryAd,
  AdImage,
  AdVideo,
  AdCard,
} from "./ad-library/platforms/meta/client.js";

export {
  getSocialProfile,
  getSocialProfilePosts,
  getSocialScan,
  getSocialPost,
} from "./social/client.js";
export {
  socialScanContinuation,
  formatSocialProfile,
  formatSocialProfilePosts,
  formatSocialScan,
  formatSocialPost,
} from "./social/format.js";
export { SocialClientError } from "./social/errors.js";
export type {
  SocialClientOptions,
  SocialProfileParams,
  SocialProfilePostsParams,
  SocialScanParams,
  SocialScanResponse,
  SocialPostParams,
} from "./social/types.js";
export {
  socialProfileDefinition,
  socialProfilePostsDefinition,
  socialPostDefinition,
} from "./social/definitions.js";

export {
  searchYoutube,
  getYoutubeTranscript,
  getYoutubeVideo,
  getYoutubeChannel,
  YoutubeClientError,
} from "./youtube/client.js";
export {
  formatYoutubeSearch,
  transcriptProgress,
  formatYoutubeTranscript,
  formatYoutubeVideo,
  formatYoutubeChannel,
} from "./youtube/format.js";
export type {
  YoutubeClientOptions,
  YoutubeSearchParams,
  YoutubeTranscriptParams,
} from "./youtube/types.js";
export {
  youtubeSearchDefinition,
  youtubeTranscriptDefinition,
  youtubeVideoDefinition,
  youtubeChannelDefinition,
} from "./youtube/definitions.js";

export {
  newAmazonReleases,
  searchAmazon,
  getAmazonProduct,
  AmazonClientError,
} from "./amazon/client.js";
export {
  formatAmazonListing,
  formatAmazonProduct,
} from "./amazon/format.js";
export type {
  AmazonListingResponse,
  AmazonProductResponse,
  AmazonNewReleasesParams,
  AmazonSearchParams,
  AmazonProductParams,
  AmazonSort,
} from "./amazon/types.js";
export {
  amazonNewReleasesDefinition,
  amazonSearchDefinition,
  amazonProductDefinition,
} from "./amazon/definitions.js";
export type {
  LinkedInAdDetailParams,
  LinkedInAdDetail,
} from "./ad-library/platforms/linkedin/schema.js";
export {
  getLinkedInAdDetail,
  searchLinkedInAds,
  formatLinkedInAds,
} from "./ad-library/platforms/linkedin/client.js";
export type {
  LinkedInAdsParams,
  LinkedInAdsResult,
} from "./ad-library/platforms/linkedin/schema.js";
export {
  adLibraryDefinition,
  type AdLibraryToolParams,
} from "./ad-library/definitions.js";
export {
  searchGoogleAds,
  formatGoogleAds,
} from "./ad-library/platforms/google/client.js";
export type {
  GoogleAdsParams,
  GoogleAdsResult,
} from "./ad-library/platforms/google/schema.js";

export {
  redditDefinition,
  fetchReddit,
  researchReddit,
  formatReddit,
  redditEvidence,
} from "./reddit/client.js";
export {
  adLibrarySearchDefinition,
  type AdLibrarySearchParams,
} from "./ad-library/unified.js";

export { searchAds, adSearchProgress, formatAdSearch, adSearchFailure, type AdSearchResult } from "./ad-library/search.js";

export * from "./youtube/operations.js";

export * from "./amazon/operations.js";

export * from "./social/operations.js";
export { executeWebAnswer, webAnswerFailure } from "./web-answer/client.js";
export { executeWebSearch } from "./web-search/client.js";
