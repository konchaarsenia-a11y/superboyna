/**
 * GB-44 п.20: локальный dry-check формулы кг+усушка → себес100.
 * Без записи в прод D1 / Worker.
 */
import assert from "node:assert/strict";
import { cost100FromKgShrink_ } from "../boinya-c/proxy/price-canon-v2.js";

const costKg = 20;
const shrinkPct = 80;
const expect = cost100FromKgShrink_(costKg, shrinkPct);
assert.equal(expect, 10);
assert.ok(Number.isFinite(expect) && expect > 0);
console.log("raw-kg-shrink dry ok", { costKg, shrinkPct, expect });
