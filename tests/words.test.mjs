import test from "node:test";
import assert from "node:assert/strict";
import { createPicker } from "../src/game.js";
import { CATEGORY_LABELS, WORDS } from "../src/words.js";

test("見出し語と学習記録の識別子に重複がない", () => {
  assert.equal(new Set(WORDS.map((entry) => entry.id)).size, WORDS.length);
  assert.equal(new Set(WORDS.map((entry) => entry.word)).size, WORDS.length);
});

test("各単語に表示用データと例文がある", () => {
  for (const entry of WORDS) {
    assert.match(entry.word, /^[a-z]{4,}$/, entry.id);
    assert.equal(entry.id, entry.word);
    assert.match(entry.phonetic, /^\/.+\/$/, entry.id);
    assert.match(entry.meaning, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, entry.id);
    const answers = entry.example.match(new RegExp(`\\b${entry.word}\\b`, "gi"));
    assert.equal(answers?.length, 1, `${entry.id}: example`);
    assert.ok(CATEGORY_LABELS[entry.category], `${entry.id}: category`);
  }
});

test("全5分野に各40語あり、30問の練習でも重複しない", () => {
  assert.equal(Object.keys(CATEGORY_LABELS).length, 5);
  for (const category of Object.keys(CATEGORY_LABELS)) {
    const pool = WORDS.filter((entry) => entry.category === category);
    assert.equal(pool.length, 40, category);
    const session = Array.from({ length: 30 }, createPicker(pool));
    assert.equal(new Set(session.map((entry) => entry.word)).size, 30, category);
  }
});
