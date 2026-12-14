// Run with node --experimental-strip-types --test scripts/test-switches.mjs (Node 22.14+).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { switchHistory, signals } from "../ui/src/switchHistory.ts";

function fixture(mode) {
  const csv = readFileSync(new URL("../fixtures/e50/2026-11-30-" + mode + ".csv", import.meta.url), "utf8");
  const [header, ...rows] = csv.trim().split(/\r?\n/).map(line => line.split(","));
  const t = rows.map(r => Math.round(Number(r[0]) * 1000));
  const map = new Map();
  for (const [id, key] of Object.entries({ bits_13: "bits13", bits_1e: "bits1e", bits_1f: "bits1f", bits_21: "mrFcMnt" })) {
    const index = header.indexOf(key + " [bits]");
    assert.ok(index > 0);
    map.set(id, { t, v: rows.map(r => Number(r[index])) });
  }
  return Object.fromEntries(switchHistory(map).map(r => [r.signal.name, r]));
}

test("E50 key on, two pedal sweeps", () => {
  const rows = fixture("key-on");
  assert.deepEqual(rows.throttle.changes.map(c => [c.to,c.value]), [[10601,0],[16611,1],[18641,0],[21486,1]]);
  assert.equal(rows.neutral.changes.length, 0);
  assert.equal(rows.pump.last.byte, 0);
});
test("E50 idle, the two monitor flags are independent", () => {
  const rows = fixture("idle");
  assert.equal(rows.mix1.changes.length, 86);
  assert.equal(rows.mix2.changes.length, 0);
  assert.equal(rows.pump.last.byte, 64);
  assert.equal(rows.egr.last.byte, 1);
});
test("one bit at a time, no adjacent signals", () => {
  for (const signal of signals) {
    const rows = switchHistory(new Map([[signal.id, {t:[0,1], v:[0,1<<signal.bit]}]]));
    assert.deepEqual(rows.filter(r => r.changes.length).map(r => r.signal.name), [signal.name]);
  }
});
test("missing and invalid bytes, gaps and link marks never create changes", () => {
  assert.deepEqual(switchHistory(new Map()), []);
  const rows = switchHistory(new Map([["bits_13", {t:[0,50,100,150,200,30000,30100,30200],v:[1,0,1,256,0,1,0,1]}]]), [60,30050], 50);
  assert.deepEqual(rows[0].changes, [{from:30100,to:30200,value:1}]);
  assert.equal(rows[0].gaps, 4);
});
test("150k samples", () => {
  const t = Array.from({length:150000}, (_,i) => i*40);
  const [r] = switchHistory(new Map([["bits_13",{t,v:t.map(ms => Number(ms >= 3000000))}]]));
  assert.deepEqual(r.changes, [{from:2999960,to:3000000,value:1}]);
});
