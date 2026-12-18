import { Type, type Static } from "typebox";
import {
  linkedinParameters,
  detailParameters,
  detailResponse,
  linkedinResponse,
  validCompanyReference,
} from "./platforms/linkedin/schema.js";
import { metaResponse } from "./platforms/meta/schema.js";
import { googleResponse } from "./platforms/google/schema.js";

const fields = linkedinParameters.properties;
const platform = Type.Union(
  [Type.Literal("meta"), Type.Literal("linkedin"), Type.Literal("google")],
  {
    description: "Ad library to search.",
  },
);
const parameters = Type.Object(
  {
    platform,
    ad_id: Type.Optional({
      ...detailParameters.properties.ad_id,
      description:
        "LinkedIn only. Fetch one known ad by its numeric ad ID. Only timeout_ms can be combined with this lookup.",
    }),
    keyword: Type.Optional({
      ...fields.keyword,
      description: "Search ads by topic or phrase.",
    }),
    page_id: Type.Optional({
      ...fields.page_id,
      description: "Numeric advertiser page ID on this platform.",
    }),
    domain: Type.Optional(
      Type.String({
        minLength: 3,
        maxLength: 253,
        description:
          "Meta or Google. Advertiser website hostname, e.g. example.com.",
      }),
    ),
    active_only: Type.Optional(
      Type.Boolean({
        description: "Meta only. Limit results to active ads (default true).",
      }),
    ),
    advertiser_id: Type.Optional(
      Type.String({
        minLength: 8,
        maxLength: 64,
        pattern: "^AR[0-9]{6,}$",
        description:
          "Google only. Advertiser ID from the Ads Transparency Center, e.g. AR17325718069984624641.",
      }),
    ),
    media_type: Type.Optional(
      Type.Union(
        [Type.Literal("text"), Type.Literal("image"), Type.Literal("video"), Type.Literal("all")],
        {
          description:
            "Google only. Creative media filter (default all).",
        },
      ),
    ),
    country: Type.Optional({
      ...fields.country,
      pattern:
        "^([A-Za-z]{2}|[Aa][Ll]{2}|[Aa][Nn][Yy][Ww][Hh][Ee][Rr][Ee])$",
      description:
        "Two-letter lookup country (default US). LinkedIn also accepts ALL; Google also accepts anywhere (its default).",
    }),
    account_owner: Type.Optional({
      ...fields.account_owner,
      description: "LinkedIn only. Advertiser account name, e.g. Microsoft.",
    }),
    linkedin_url: Type.Optional({
      ...fields.linkedin_url,
      description:
        "LinkedIn only. Company slug or company URL, with or without https://. Use account_owner for a display name.",
    }),
    payer: Type.Optional({
      ...fields.payer,
      description: "LinkedIn only. Find or filter ads by paying entity.",
    }),
    date_option: Type.Optional({
      ...fields.date_option,
      description:
        "LinkedIn only. Search period. Choose custom-date-range for explicit dates.",
    }),
    start_date: Type.Optional({
      ...fields.start_date,
      description: "LinkedIn custom range. First day, YYYY-MM-DD.",
    }),
    end_date: Type.Optional({
      ...fields.end_date,
      description:
        "LinkedIn custom range. Last day, before today (UTC); at most 364 days inclusive.",
    }),
    sort: Type.Optional({
      ...fields.sort,
      description: "LinkedIn only. Order by newest (default) or oldest.",
    }),
    include_details: Type.Optional({
      ...fields.include_details,
      description:
        "LinkedIn only. Fetch ad detail pages for fuller copy, creative fields and published disclosures (up to 25 ads per call; default false).",
    }),
    include_transparency: Type.Optional({
      ...fields.include_transparency,
      description:
        "LinkedIn only. Fetch detail pages for payer, dates, impressions and targeting disclosures (default false).",
    }),
    max_ads: Type.Optional({
      ...fields.max_ads,
      description:
        "Requested maximum, 1–300. Default and minimum effective limit: Meta 10, LinkedIn 24, Google 40.",
    }),
    timeout_ms: Type.Optional({
      ...fields.timeout_ms,
      description:
        "Server time budget in milliseconds. Defaults to 180000 for LinkedIn search and 120000 for other lookups.",
    }),
    cursor: Type.Optional({
      ...fields.cursor,
      description:
        "Opaque continuation token. Pass the returned next_request unchanged.",
    }),
  },
  { additionalProperties: false },
);

export type AdLibrarySearchParams = Static<typeof parameters>;
export const adLibrarySearchDefinition = {
  name: "ad_library",
  label: "Ad Library",
  description:
    "Search Meta, LinkedIn or Google ad libraries by keyword, advertiser or domain to find ad copy, creatives, and advertiser details.",
  parameters,
  outputSchema: Type.Object({
    platform,
    status: Type.Union(
      ["ok", "partial", "not_found", "ambiguous", "error"].map((value) =>
        Type.Literal(value),
      ),
    ),
    response: Type.Optional(
      Type.Union([
        metaResponse,
        linkedinResponse,
        detailResponse,
        googleResponse,
      ]),
    ),
    error: Type.Optional(
      Type.Object({ code: Type.String() }, { additionalProperties: true }),
    ),
    request: Type.Optional(parameters),
    resolved_page_request: Type.Optional(parameters),
    next_request: Type.Optional(parameters),
  }),
};

export function inputCorrection(p: AdLibrarySearchParams): string | undefined {
  if (p.ad_id !== undefined) {
    if (
      p.platform !== "linkedin" ||
      !/^[0-9]{1,32}$/.test(p.ad_id) ||
      Object.keys(p).some(
        (key) => !["ad_id", "platform", "timeout_ms"].includes(key),
      )
    )
      return "For one LinkedIn ad, supply platform linkedin and a numeric ad_id. Only timeout_ms is optional.";
    return;
  }
  if (p.platform === "google") {
    const foreignField = [
      "keyword",
      "page_id",
      "active_only",
      "account_owner",
      "linkedin_url",
      "payer",
      "date_option",
      "start_date",
      "end_date",
      "sort",
      "include_details",
      "include_transparency",
    ].find((key) => key in p);
    if (foreignField)
      return `${foreignField} is not supported on Google. Use domain or advertiser_id.`;
    if ([p.domain, p.advertiser_id].filter((v) => v !== undefined).length !== 1)
      return "For Google, supply exactly one of domain or advertiser_id.";
    if (p.advertiser_id && !/^AR[0-9]{6,}$/.test(p.advertiser_id))
      return "Google advertiser_id starts with AR followed by digits, e.g. AR17325718069984624641.";
    if (p.country?.toUpperCase() === "ALL")
      return "Use anywhere (the default) or a two-letter country for Google.";
    if (
      p.country !== undefined &&
      !/^(anywhere|[A-Za-z]{2})$/.test(p.country.trim())
    )
      return "Google accepts a two-letter country or anywhere.";
    return;
  }
  if (p.platform === "meta") {
    const googleField = ["advertiser_id", "media_type"].find(
      (key) => key in p,
    );
    if (googleField)
      return `${googleField} is Google-only. For Meta, use keyword, domain or page_id.`;
    const linkedinField = [
      "account_owner",
      "linkedin_url",
      "payer",
      "date_option",
      "start_date",
      "end_date",
      "sort",
      "include_details",
      "include_transparency",
    ].find((key) => key in p);
    if (linkedinField)
      return `${linkedinField} is LinkedIn-only. For Meta, use keyword, domain or page_id.`;
    if (
      [p.keyword, p.domain, p.page_id].filter((v) => v !== undefined).length !==
      1
    )
      return "For Meta, supply exactly one of keyword, domain or page_id.";
    if (p.domain && p.cursor)
      return "Start a page_id search to paginate a resolved Meta advertiser.";
    if (p.country?.toUpperCase() === "ALL")
      return "Choose a two-letter country for Meta.";
    return;
  }
  if (p.advertiser_id !== undefined || p.media_type !== undefined)
    return "advertiser_id and media_type are Google-only. For LinkedIn, use account_owner or linkedin_url.";
  if (p.domain !== undefined || p.active_only !== undefined)
    return "For LinkedIn, use account_owner for an advertiser name or linkedin_url for a company page. domain and active_only are Meta-only.";
  if (
    [p.keyword, p.page_id, p.linkedin_url].filter((v) => v !== undefined)
      .length > 1
  )
    return "Choose at most one LinkedIn keyword, page_id or linkedin_url.";
  if (
    ![p.keyword, p.page_id, p.linkedin_url, p.payer, p.account_owner].some(
      (v) => v?.trim(),
    )
  )
    return "Supply a LinkedIn keyword, page_id, linkedin_url, payer or account_owner.";
  if (p.linkedin_url && !validCompanyReference(p.linkedin_url.trim()))
    return /linkedin\.com\/in\//i.test(p.linkedin_url)
      ? "This is a personal profile. Use a company slug or company URL, or account_owner to search an advertiser name."
      : "Use a LinkedIn company URL or company slug. Use account_owner for a display name.";
  if (p.start_date || p.end_date || p.date_option === "custom-date-range") {
    if (!(p.start_date && p.end_date && p.date_option === "custom-date-range"))
      return "Supply date_option custom-date-range with both start_date and end_date.";
    const dates = [p.start_date, p.end_date].map(
      (value) => new Date(value + "T00:00:00Z"),
    );
    const latest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (p.end_date > latest)
      return `LinkedIn end_date must be before today (UTC). Use ${latest} or earlier.`;
    if (
      dates.some(
        (d, i) =>
          !Number.isFinite(d.getTime()) ||
          d.toISOString().slice(0, 10) !== [p.start_date, p.end_date][i],
      ) ||
      p.start_date > p.end_date ||
      dates[1].getTime() - dates[0].getTime() > 363 * 86400000
    )
      return "Use valid, ordered dates spanning at most 364 days inclusive.";
  }
}
