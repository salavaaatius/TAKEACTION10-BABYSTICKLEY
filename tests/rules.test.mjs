import { test } from "node:test";
import assert from "node:assert/strict";
import { daysLabel, hasZone, percent, status } from "../src/lib/rules.mjs";
for (const n of [1, 3, 7, 10, 30, 43, 365, 10000]) {
  test("Срок " + n, () => {
    assert.equal(percent(0, n), 0);
    assert.equal(percent(n, n), 100);
    assert.ok(percent(n - 1, n) < 100);
    assert.equal(status(n, n, 1, false), "Сегодня");
    assert.equal(status(n, n + 1, 1, false), "Пропущено");
    assert.equal(status(n, n + 1, 1, true), "Выполнено");
  });
}
test("Дни до вступления и после текущего дня", () => {
  assert.equal(status(1, 5, 4, false), "До вступления");
  assert.equal(status(6, 5, 4, false), "Впереди");
  assert.equal(status(4, 5, 4, true), "Выполнено");
});
test("Часовые пояса", () => {
  assert.ok(hasZone("Europe/Moscow"));
  assert.ok(hasZone("America/New_York"));
  assert.ok(!hasZone("invalid"));
});
test("Склонения", () => {
  assert.deepEqual([1, 2, 5, 11, 14, 21, 32, 115].map(daysLabel), [
    "день",
    "дня",
    "дней",
    "дней",
    "дней",
    "день",
    "дня",
    "дней",
  ]);
});
