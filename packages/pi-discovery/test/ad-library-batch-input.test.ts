import assert from "node:assert/strict";
import { test } from "node:test";
import { Check } from "typebox/value";
import { batchItemsSchema, normalizeBatchItems } from "../../melon-data/src/ad-library/batch-input.js";
import { AdLibraryClientError } from "../../melon-data/src/ad-library/transport.js";

test("batch items keep positions and duplicate selectors and send effective public search filters", () => {
  const meta = { platform: "meta", domain: "WWW.Example.com", active_only: false };
  const input = [
    meta,
    { platform: "google", advertiser_id: "AR123456" },
    { platform: "linkedin", linkedin_url: "HTTPS://de.linkedin.com/company/Example/mycompany/", country: "all", payer: " Example Ltd " },
    meta,
  ];
  const normalized = normalizeBatchItems(input);
  assert.deepEqual(normalized, [
    { platform: "meta", domain: "example.com", country: "US", active_only: false },
    { platform: "google", advertiser_id: "AR123456", country: "anywhere", media_type: "all" },
    { platform: "linkedin", linkedin_url: "example", country: "ALL", payer: "Example Ltd", sort: "newest" },
    { platform: "meta", domain: "example.com", country: "US", active_only: false },
  ]);
  assert.deepEqual(normalizeBatchItems(normalized), normalized);
  assert.equal(meta.domain, "WWW.Example.com");
  assert.ok(Check(batchItemsSchema, normalized));
});

test("date ranges, region and media filters keep their provider's semantics", () => {
  assert.deepEqual(normalizeBatchItems([
    { platform: "linkedin", account_owner: "ACME", date_option: "custom-date-range", start_date: "2024-01-01", end_date: "2024-02-29", sort: "oldest" },
    { platform: "google", domain: "WWW.Example.com", country: "de", media_type: "video" },
    { platform: "meta", page_id: "012" },
  ]), [
    { platform: "linkedin", account_owner: "ACME", country: "US", date_option: "custom-date-range", start_date: "2024-01-01", end_date: "2024-02-29", sort: "oldest" },
    { platform: "google", domain: "example.com", country: "DE", media_type: "video" },
    { platform: "meta", page_id: "012", country: "US", active_only: true },
  ]);
});

test("one to 24 actual first-page searches are allowed", () => {
  const item = { platform: "meta", keyword: "ACME" };
  assert.equal(normalizeBatchItems(Array(24).fill(item)).length, 24);
  for (const input of [[], Array(25).fill(item), Array(2), [null], {}, "abc", [{ ...item, platform: "other" }]])
    assert.throws(() => normalizeBatchItems(input), AdLibraryClientError);
  for (const field of ["cursor", "page", "max_ads", "timeout_ms", "include_details", "include_transparency", "ad_id", "extra"]) {
    const input = [{ platform: "linkedin", page_id: "12", [field]: true }];
    assert.equal(Check(batchItemsSchema, input), false);
    assert.throws(() => normalizeBatchItems(input), AdLibraryClientError);
  }
});

test("selectors, filters, and bounds are validated before submission", () => {
  const invalid = [
    { platform: "meta" },
    { platform: "meta", domain: "https://example.com" },
    { platform: "meta", keyword: " " },
    { platform: "meta", keyword: "x".repeat(201) },
    { platform: "meta", domain: "example.com", page_id: "12" },
    { platform: "meta", keyword: "x", country: "all" },
    { platform: "google", advertiser_id: "AR123" },
    { platform: "google", advertiser_id: "AR" + "1".repeat(33) },
    { platform: "google", domain: "example.com", keyword: "ACME" },
    { platform: "google", domain: "example.com", country: "ALL" },
    { platform: "linkedin", linkedin_url: "linkedin.com/in/example" },
    { platform: "linkedin", page_id: "12", keyword: "ACME" },
    { platform: "linkedin", sort: "oldest" },
    { platform: "linkedin", payer: "x", start_date: "2024-02-01" },
    { platform: "linkedin", payer: "x", date_option: "custom-date-range", start_date: "2023-02-29", end_date: "2023-03-01" },
  ];
  for (const item of invalid)
    assert.throws(() => normalizeBatchItems([item]), AdLibraryClientError, JSON.stringify(item));
});
