import assert from "node:assert/strict";
import { test } from "node:test";
import * as source from "../src/index.ts";
import * as built from "../dist/melon-data.mjs";

const row = { archive_id: "1", page_id: "12", page_name: "Example" };
const coverage = { complete:true, unique_ads:1, reason:"results_exhausted", is_lower_bound:false, target_reached:true };
const receipt = {
  id:"example", provider:"meta_ad_library", mode:"page", country:"DE",
  active_only:true, query:"12", resolved_page:null, ads:[row], pages:[{}],
  partial:false, truncated:false, truncation:[], failed_pages:[], complete:true,
  coverage, observed_at:"2026-12-23T12:00:00Z", timings:{queue_ms:0,upstream_ms:1,total_ms:1},
};
for (const [name,client] of Object.entries({source,built})) {
  test("Meta "+name+" checks advertiser, freshness and complete evidence",async()=>{
    const read=(fields,selector={page_id:"12"})=>client.searchAdLibrary({...selector,country:"DE"},{
      env:{DISCOVERY_BASE_URL:"https://fixture.invalid"},
      fetch:async()=>Response.json({...receipt,...fields})
    });
    assert.equal((await read({})).coverage.unique_ads,1);
    const inactive = { ads:[{...row,active:false}] };
    await assert.rejects(read(inactive),{code:"malformed"});
    await assert.rejects(read({active_only:false}),{code:"malformed"});
    const all = await read({...inactive,active_only:false},{page_id:"12",active_only:false});
    assert.equal(all.ads[0].active,false);
    assert.equal((await read({coverage:null,observed_at:null})).ads.length,1);
    for(const bad of [{ads:[{...row,page_id:"123"}]}, {observed_at:"unknown"},
      {coverage:{...coverage,unique_ads:3}}, {next_cursor:"more"}, {unresolved_rows:1},
      {coverage:{...coverage,is_lower_bound:true}}, {dropped:2}]) {
      await assert.rejects(read(bad),{code:"malformed"});
    }
    await assert.rejects(read({resolved_page:{page_id:"321"}},{domain:"example.test"}),{code:"malformed"});
    const gap={...coverage,complete:false,is_lower_bound:true,reason:"collection_incomplete",target_reached:false};
    assert.equal((await read({coverage:gap,unresolved_rows:1})).coverage.complete,false);
  });
}
