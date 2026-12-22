import { test } from "node:test";
import assert from "node:assert/strict";
import { createRestartScheduler } from "./lifecycle.js";

test("beberapa permintaan restart berdekatan hanya menjalankan satu restart (yang terakhir menang)", async () => {
  let runs = 0;
  const r = createRestartScheduler(() => { runs += 1; });
  r.schedule(40);
  r.schedule(5);
  r.schedule(10);
  assert.equal(r.pending(), true);
  await new Promise((done) => setTimeout(done, 80));
  assert.equal(runs, 1);
  assert.equal(r.pending(), false);
});
