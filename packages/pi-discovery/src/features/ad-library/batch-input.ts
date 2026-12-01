import { Type, type Static } from "typebox";
import { Check } from "typebox/value";
import { googleAdsRequest } from "./platforms/google/client.js";
import { googleParameters } from "./platforms/google/schema.js";
import { linkedinParameters } from "./platforms/linkedin/schema.js";
import { adLibraryRequest } from "./platforms/meta/client.js";
import { AdLibraryClientError } from "./transport.js";
import { inputCorrection } from "./unified.js";

const google = googleParameters.properties;
const linkedin = linkedinParameters.properties;
const metaItem = Type.Object({
  platform: Type.Literal("meta"),
  keyword: linkedin.keyword,
  page_id: linkedin.page_id,
  domain: google.domain,
  country: Type.Optional(Type.String({ pattern: "^[A-Za-z]{2}$" })),
  active_only: Type.Optional(Type.Boolean()),
}, { additionalProperties: false, description: "Choose one Meta keyword, page_id or domain." });

const linkedinItem = Type.Object({
  platform: Type.Literal("linkedin"),
  keyword: linkedin.keyword,
  page_id: linkedin.page_id,
  linkedin_url: linkedin.linkedin_url,
  account_owner: linkedin.account_owner,
  payer: linkedin.payer,
  country: linkedin.country,
  date_option: linkedin.date_option,
  start_date: linkedin.start_date,
  end_date: linkedin.end_date,
  sort: linkedin.sort,
}, { additionalProperties: false, description: "Choose up to one LinkedIn keyword, page_id or linkedin_url. A payer or account_owner can filter the search or serve as its selector." });

const googleItem = Type.Object({
  platform: Type.Literal("google"),
  advertiser_id: Type.Optional(Type.String({ pattern: "^AR[0-9]{6,32}$", maxLength: 34 })),
  domain: google.domain,
  country: Type.Optional(Type.String({ pattern: "^([A-Za-z]{2}|[Aa][Nn][Yy][Ww][Hh][Ee][Rr][Ee])$" })),
  media_type: google.media_type,
}, { additionalProperties: false, description: "Choose one Google advertiser_id or domain." });

const maxBatchItems = 24;
const batchItemSchema = Type.Union([metaItem, linkedinItem, googleItem]);
export const batchItemsSchema = Type.Array(batchItemSchema, {
  minItems: 1,
  maxItems: maxBatchItems,
  description: "Ordered first-page Ad Library searches. Repeated items retain their positions.",
});
export type BatchItem = Static<typeof batchItemSchema>;

function normalizeItem(value: unknown): BatchItem {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new AdLibraryClientError("invalid_request");
  const item = Object.fromEntries(Object.entries(value).map(([field, entry]) =>
    [field, typeof entry === "string" ? entry.trim() : entry],
  ));
  if (!Check(batchItemSchema, item)) throw new AdLibraryClientError("invalid_request");

  if (item.platform === "linkedin") {
    if (inputCorrection(item)) throw new AdLibraryClientError("invalid_request");
    // Each accepted reference identifies exactly one company slug or numeric ID.
    if (item.linkedin_url) {
      const reference = item.linkedin_url.toLowerCase();
      const [, companyPath = reference] = reference.split("/company/");
      item.linkedin_url = companyPath.split("/")[0];
    }
    return { ...item, country: (item.country ?? "US").toUpperCase(), sort: item.sort ?? "newest" };
  }
  if (item.platform === "google") {
    const { platform, ...filters } = item;
    const { max_ads, timeout_ms, cursor, ...normalized } = googleAdsRequest(filters);
    return { platform, ...normalized };
  }
  const { platform, ...filters } = item;
  const { max_ads, timeout_ms, cursor, ...normalized } = adLibraryRequest(filters);
  return { platform, ...normalized };
}

export function normalizeBatchItems(input: unknown): BatchItem[] {
  if (!Array.isArray(input) || input.length === 0 || input.length > maxBatchItems)
    throw new AdLibraryClientError("invalid_request");
  return Array.from(input, normalizeItem);
}
