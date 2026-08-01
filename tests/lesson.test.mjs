import test from "node:test";
import assert from "node:assert/strict";
import { answersMatch, makeQueue, matchingCharacters, normalizeAnswer } from "../src/lesson.js";
import { WORDS } from "../src/words.js";

test("ランダム出題は指定数を満たし、境界でも同じ単語を連続させない", () => {
  const pool = WORDS.slice(0, 4);
  const queue = makeQueue(pool, 20, { random: () => 0.42 });
  assert.equal(queue.length, 20);
  for (let index = 1; index < queue.length; index += 1) {
    assert.notEqual(queue[index].id, queue[index - 1].id);
  }
});

test("アルファベット順と未学習優先を選べる", () => {
  const pool = [WORDS[2], WORDS[0], WORDS[1]];
  const alphabetical = makeQueue(pool, 3, { order: "alphabetical" });
  assert.deepEqual(alphabetical.map((entry) => entry.word), ["achieve", "avoid", "continue"]);
  const prioritized = makeQueue(pool, 3, {
    order: "unlearned",
    mastered: [WORDS[2].id, WORDS[0].id],
    random: () => 0.3,
  });
  assert.equal(prioritized[0].id, WORDS[1].id);
});

test("例文判定は大文字・連続空白・引用符の形を吸収する", () => {
  const target = "I didn't realize how late it was.";
  assert.ok(answersMatch("  i DIDN’T   realize how late it was. ", target));
  assert.equal(normalizeAnswer("ＡＣＨＩＥＶＥ"), "achieve");
  assert.ok(matchingCharacters("achive", "achieve") < "achive".length);
});
