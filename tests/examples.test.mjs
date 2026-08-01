import test from "node:test";
import assert from "node:assert/strict";
import { EXAMPLE_TYPE_LABELS, examplesFor, selectExample } from "../src/examples.js";
import { WORDS } from "../src/words.js";

test("全50語に基本・会話・質問の3種類がある", () => {
  assert.deepEqual(Object.keys(EXAMPLE_TYPE_LABELS), ["standard", "conversation", "question"]);
  for (const word of WORDS) {
    const examples = examplesFor(word);
    assert.equal(examples.length, 3, word.id);
    assert.equal(new Set(examples.map((example) => example.text)).size, 3, word.id);
    for (const example of examples) {
      assert.ok(example.text.toLowerCase().includes(word.word.toLowerCase()), `${word.id}: ${example.type}`);
    }
    assert.ok(examples.find((example) => example.type === "question").text.endsWith("?"), word.id);
  }
});

test("種類指定とランダム選択ができる", () => {
  const word = WORDS[0];
  assert.equal(selectExample(word, "standard").text, word.example);
  assert.equal(selectExample(word, "question").type, "question");
  assert.equal(selectExample(word, "random", () => 0.99).type, "question");
});
