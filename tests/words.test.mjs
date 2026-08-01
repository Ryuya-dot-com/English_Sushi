import test from "node:test";
import assert from "node:assert/strict";
import { CATEGORY_LABELS, WORDS } from "../src/words.js";

test("教材には重複のない50語が含まれる", () => {
  assert.equal(WORDS.length, 50);
  assert.equal(new Set(WORDS.map((entry) => entry.id)).size, WORDS.length);
  assert.equal(new Set(WORDS.map((entry) => entry.word)).size, WORDS.length);
});

test("各単語に表示用データと例文がある", () => {
  for (const entry of WORDS) {
    assert.ok(entry.word.length >= 4, `${entry.id}: word`);
    assert.ok(entry.phonetic.startsWith("/"), `${entry.id}: phonetic`);
    assert.ok(entry.meaning.length > 1, `${entry.id}: meaning`);
    assert.ok(entry.example.toLowerCase().includes(entry.word.toLowerCase()), `${entry.id}: example`);
    assert.ok(CATEGORY_LABELS[entry.category], `${entry.id}: category`);
  }
});

test("5分野に10語ずつ収録されている", () => {
  for (const category of Object.keys(CATEGORY_LABELS)) {
    assert.equal(WORDS.filter((entry) => entry.category === category).length, 10, category);
  }
});
