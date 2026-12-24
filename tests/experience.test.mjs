import { test } from "node:test";
import assert from "node:assert/strict";
import { experience } from "../src/lib/experience.mjs";

test("Уровни на границах и первый день", () => {
  for (const [days, level, within] of [
    [0, 1, 0],
    [1, 1, 10],
    [9, 1, 90],
    [10, 2, 0],
    [31, 4, 10],
  ]) {
    const result = experience({ mind: days });
    assert.equal(result.level, level);
    assert.equal(result.within, within);
    assert.equal(result.total, days * 10);
    assert.equal(result.awards[0].earned, days > 0);
  }
});

test("Награды за дни и разные направления", () => {
  const earned = (counts) => experience(counts).awards.map((a) => a.earned);
  assert.deepEqual(earned({ body: 6 }), [true, false, false, false]);
  assert.deepEqual(earned({ body: 7 }), [true, true, false, false]);
  assert.deepEqual(earned({ body: 6, connection: 1 }), [
    true,
    true,
    true,
    false,
  ]);
  assert.deepEqual(earned({ mind: 29, discipline: 1 }), [
    true,
    true,
    true,
    true,
  ]);
});
