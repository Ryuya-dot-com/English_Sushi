import test from "node:test";
import assert from "node:assert/strict";
import { readSettings } from "../src/settings.js";

const saved = { mode: "challenge", category: "daily", length: 20 };

test("共有URLの出題設定が端末に保存した設定に優先する", () => {
  assert.deepEqual(readSettings("", saved), saved);
  assert.deepEqual(readSettings("?category=work", saved), { ...saved, category: "work" });
  const shared = { mode: "practice", category: "all", length: 30 };
  assert.deepEqual(readSettings(new URLSearchParams(shared), saved), shared);
});

test("不正な分野や出題数では空の出題範囲を作らない", () => {
  const defaults = { mode: "practice", category: "all", length: 10 };
  assert.deepEqual(readSettings("?mode=test&category=__proto__&length=Infinity", saved), defaults);
  assert.deepEqual(readSettings("", { category: "other", length: -1 }), defaults);
});
