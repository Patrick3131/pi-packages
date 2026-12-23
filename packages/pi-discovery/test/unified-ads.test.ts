import assert from "node:assert/strict";
import test from "node:test";
import { Check } from "typebox/value";
import { registerAdLibrary } from "../src/features/ad-library/tools.js";
import { adLibraryDefinition } from "../../melon-data/src/ad-library/definitions.js";
import type { AdLibrarySearchParams } from "../../melon-data/src/ad-library/unified.js";
import type { AgentToolResult } from "@earendil-works/pi-coding-agent";

type Tool = {
  name: string;
  execute(
    id: string,
    args: AdLibrarySearchParams,
  ): Promise<AgentToolResult<unknown>>;
};
const registered: Tool[] = [];
registerAdLibrary({ on() {}, registerTool: (t: Tool) => registered.push(t) } as never);
const tool = registered.find((t) => t.name === "ad_library")!;
async function call(params: AdLibrarySearchParams) {
  assert.ok(Check(adLibraryDefinition.parameters, params));
  const result = await tool.execute("test", params);
  assert.ok(Check(adLibraryDefinition.outputSchema, result.structuredContent));
  return {
    data: result.structuredContent as {
      next_request?: AdLibrarySearchParams;
      response?: { ads: unknown[] };
      status: string;
    },
    text: result.content
      .map((c) => (c.type === "text" ? c.text : ""))
      .join("\n"),
  };
}
const base = {
  id: "receipt",
  mode: "keyword",
  query: "test",
  country: "US",
  ads: [],
  pages: [],
  failed_pages: [],
  truncation: [],
  truncated: false,
  partial: false,
  timings: { queue_ms: 0, upstream_ms: 1, total_ms: 1 },
};
test("registered tool round-trips provider defaults, filters, and opaque cursors", async (t) => {
  const requests: Record<string, unknown>[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    requests.push(body);
    const pagination = {
      complete: !!body.cursor,
      next_cursor: body.cursor ? null : "opaque+token",
      dropped: 0,
    };
    if (url.endsWith("/linkedin/search"))
      return Response.json({
        ...base,
        ...pagination,
        provider: "linkedin_ad_library",
        sort: "newest",
        date_option: null,
        total_ads: null,
        advertisers: [],
        max_ads_adjustment: null,
        cap_reason: null,
        transparency: null,
      });
    if (url.endsWith("/google/search"))
      return Response.json({
        ...base,
        ...pagination,
        mode: "domain",
        provider: "google_ads_transparency",
        country: "anywhere",
        media_type: body.media_type ?? "all",
        total_ad_count: null,
        copy_unparsed: 0,
        retry_after_s: null,
      });
    assert.ok(url.endsWith("/v1/ad-library/meta/search"));
    return Response.json({
      ...base,
      ...pagination,
      provider: "meta_ad_library",
      resolved_page: null,
      active_only: body.active_only,
    });
  });
  const cases: AdLibrarySearchParams[] = [
    { platform: "meta", keyword: "test", active_only: false },
    { platform: "meta", page_id: "123", max_ads: 48 },
    {
      platform: "linkedin",
      payer: "Test",
      country: "DE",
      include_details: true,
    },
    { platform: "linkedin", account_owner: "Test", max_ads: 48 },
    { platform: "google", domain: "thehoopsgeek.com", media_type: "image" },
    { platform: "google", advertiser_id: "AR17325718069984624641", country: "DE" },
  ];
  for (const args of cases) {
    const first = await call(args);
    const limit =
      args.max_ads ??
      (args.platform === "meta"
        ? 10
        : args.platform === "linkedin"
          ? 24
          : 40);
    const body = requests.at(-1);
    assert.equal(body?.max_ads, limit);
    assert.deepEqual(first.data.next_request, {
      ...args,
      max_ads: limit,
      cursor: "opaque+token",
    });
    assert.ok(first.text.includes(JSON.stringify(first.data.next_request)));
    const last = await call(first.data.next_request!);
    assert.deepEqual(requests.at(-1), { ...body, cursor: "opaque+token" });
    assert.equal(last.data.next_request, undefined);
  }
  const domain = await call({ platform: "meta", domain: "example.com" });
  assert.equal(domain.data.next_request, undefined);
  // Unlike Meta, a Google domain search continues through its cursor.
  const google = await call({ platform: "google", domain: "example.com" });
  assert.deepEqual(google.data.next_request, {
    platform: "google",
    domain: "example.com",
    max_ads: 40,
    cursor: "opaque+token",
  });
});
test("a repeated Meta cursor keeps the receipt without recommending the same page", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    ...base, provider: "meta_ad_library", complete: false, next_cursor: "same",
    resolved_page: null, active_only: true,
  }));
  const result = await call({ platform: "meta", keyword: "test", cursor: "same" });
  assert.equal(result.data.next_request, undefined);
  assert.match(result.text, /Stop this sweep/);
  assert.doesNotMatch(result.text, /Next request:/);
});

test("unconfirmed Google continuation preserves the receipt without a retry loop", async (t) => {
  let nextCursor: string | null = "already-tried";
  t.mock.method(globalThis, "fetch", async () => Response.json({
    ...base, mode: "domain", provider: "google_ads_transparency", country: "anywhere",
    media_type: "all", complete: false, copy_unparsed: 0, next_cursor: nextCursor,
    truncated: true, truncation: ["cursor_unknown"],
  }));
  const params = { platform: "google", domain: "x.com", cursor: "already-tried" } as const;
  const repeated = await call(params);
  assert.equal(repeated.data.next_request, undefined);
  assert.match(repeated.text, /continuation.*unconfirmed|exhaustion.*unconfirmed/i);
  assert.doesNotMatch(repeated.text, /No ads found|resolved page_id|Next request:/);
  nextCursor = null;
  const ended = await call(params);
  assert.equal(ended.data.next_request, undefined);
  assert.doesNotMatch(ended.text, /No ads found|resolved page_id/);
});

test("incompatible selectors fail locally with a correction", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  for (const params of [
    { platform: "meta", country: "ALL", keyword: "x" },
    { platform: "meta", keyword: "x", include_details: true },
    { platform: "linkedin", domain: "example.com" },
    { platform: "linkedin", payer: "x", end_date: "2026-10-01" },
    { platform: "google", country: "ALL", domain: "x.com" },
    { platform: "google", keyword: "x" },
    { platform: "google", domain: "x.com", advertiser_id: "AR1234567" },
    { platform: "google", linkedin_url: "x", domain: "x.com" },
    { platform: "meta", advertiser_id: "AR1234567", keyword: "x" },
    { platform: "linkedin", media_type: "image", keyword: "x" },
  ] as const) {
    const result = await call(params);
    assert.equal(result.data.status, "error");
    assert.match(
      result.text,
      /country|account_owner|date_option|LinkedIn-only|Google|anywhere|advertiser_id|media_type/,
    );
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("company links, personal profiles and scoped failures", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      {
        error: {
          code: "ad_library_blocked",
          request_id: "req-1",
          stage: "initial_results",
          attempts: 5,
          upstream_status_counts: { "403": 5 },
          resolved_page_id: "123",
        },
      },
      { status: 502 },
    ),
  );
  for (const linkedin_url of [
    "linkedin.com/company/Example",
    "HTTP://de.linkedin.com/company/123/mycompany/",
    "Example",
  ]) {
    const result = await call({ platform: "linkedin", linkedin_url });
    assert.match(result.text, /HTTP 403 × 5/);
    assert.match(result.text, /5 attempts/);
    assert.match(result.text, /123.*initial_results.*req-1/);
  }
  for (const linkedin_url of [
    "linkedin.com/in/example",
    "https://linkedin.com.evil.com/company/example",
  ]) {
    const result = await call({ platform: "linkedin", linkedin_url });
    assert.match(result.text, /account_owner/);
  }
  assert.equal(fetch.mock.callCount(), 3);
});

test("partial LinkedIn pages show only the failed page's attempts", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      ...base,
      provider: "linkedin_ad_library",
      sort: "newest",
      date_option: null,
      total_ads: null,
      advertisers: [],
      max_ads_adjustment: null,
      cap_reason: null,
      transparency: null,
      complete: false,
      partial: true,
      dropped: 0,
      next_cursor: null,
      failed_pages: [
        {
          page: 2,
          error_code: "ad_library_upstream",
          reason: "http_status",
          stage: "pagination",
          attempts: 2,
          upstream_status_counts: { "503": 1 },
        },
      ],
    }),
  );
  const result = await call({ platform: "linkedin", keyword: "test" });
  assert.equal(result.data.status, "partial");
  assert.match(
    result.text,
    /pagination.*http_status.*2 attempts.*HTTP 503 × 1.*receipt/,
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test("exact ID dispatch and manual continuation recovery", async (t) => {
  let paths: string[] = [];
  const params = {
    platform: "linkedin",
    keyword: "example",
    cursor: "opaque",
  } as const;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    paths.push(new URL(url).pathname);
    if (url.endsWith("/detail")) {
      assert.deepEqual(JSON.parse(String(init.body)), { ad_id: "42" });
      return Response.json(
        { error: { code: "ad_library_ad_not_found", stage: "detail" } },
        { status: 404 },
      );
    }
    return Response.json(
      {
        error: {
          code: "ad_library_rate_limited",
          stage: "pagination",
          retry_same_cursor: true,
          request_id: "receipt",
        },
      },
      { status: 429, headers: { "retry-after": "5" } },
    );
  });
  assert.equal(
    (await call({ platform: "linkedin", ad_id: "42", include_details: false }))
      .data.status,
    "error",
  );
  assert.equal(
    (await call({ platform: "meta", ad_id: "42" })).data.status,
    "error",
  );
  assert.equal(
    (await call({ platform: "linkedin", ad_id: "42" })).data.status,
    "not_found",
  );
  const failed = await call(params);
  assert.deepEqual(failed.data.next_request, params);
  assert.equal(failed.data.status, "error");
  assert.match(failed.text, /Retry after 5 s/);
  assert.deepEqual(paths, [
    "/v1/ad-library/linkedin/detail",
    "/v1/ad-library/linkedin/search",
  ]);
});

test("LinkedIn corrections use UTC and sanitize Discovery validation errors", async (t) => {
  const request_id = "250bc38a-8a23-4ce3-b29f-474e1a204c4a";
  const validation = { field: "end_date", reason: "before_today_utc", latest: "2026-12-16" };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: { code: "invalid_request", request_id, message: "private",
      validation: { ...validation, raw: "private" } } }, { status: 400 }));
  const args = { platform: "linkedin", keyword: "test" } as const;
  const correction = await call({ ...args, date_option: "custom-date-range",
    start_date: "2026-10-19", end_date: "2099-12-18" });
  assert.match(correction.text, /UTC.*\d{4}-\d{2}-\d{2}/);
  assert.equal(fetch.mock.callCount(), 0);
  const result = await call(args);
  assert.match(result.text, /end_date.*UTC.*2026-12-16/);
  assert.equal(result.text.split(request_id).length, 2);
  assert.ok(!JSON.stringify(result).includes("private"));
  assert.deepEqual((result.data as any).error.validation, validation);
});
