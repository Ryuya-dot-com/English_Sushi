import test from "node:test";
import assert from "node:assert/strict";
import {
  COMBO_BONUS,
  COMBO_STEP,
  COURSES,
  PLATE_TIERS,
  courseWords,
  createPicker,
  formatYen,
  plateFor,
  plateTravelMs,
  settleCourse,
} from "../src/game.js";
import { WORDS } from "../src/words.js";

test("皿の値段は単語が長いほど高くなる", () => {
  assert.equal(plateFor("start").price, 150);
  assert.equal(plateFor("achieve").price, 240);
  assert.equal(plateFor("introduce").price, 340);
  assert.equal(plateFor("environment").price, 500);
  let previous = 0;
  for (const tier of PLATE_TIERS) {
    assert.ok(tier.price > previous, tier.tier);
    previous = tier.price;
  }
});

test("全コースに十分な出題プールがあり、長さ制限を守る", () => {
  for (const course of COURSES) {
    const pool = courseWords(WORDS, course);
    assert.ok(pool.length >= 8, course.id);
    for (const entry of pool) {
      assert.ok(entry.word.length >= course.minLength, `${course.id}: ${entry.word}`);
      assert.ok(entry.word.length <= course.maxLength, `${course.id}: ${entry.word}`);
    }
  }
});

test("ベルトの走行時間は単語の長さとコースの速さで決まる", () => {
  const [casual, standard, premium] = COURSES;
  assert.ok(plateTravelMs("achieve", premium) < plateTravelMs("achieve", standard));
  assert.ok(plateTravelMs("achieve", casual) > plateTravelMs("achieve", standard));
  assert.ok(plateTravelMs("communication", standard) > plateTravelMs("manage", standard));
});

test("ピッカーは同じ単語を連続で出さない", () => {
  const pool = WORDS.slice(0, 5);
  const pick = createPicker(pool);
  let previous = pick();
  for (let index = 0; index < 200; index += 1) {
    const next = pick();
    assert.notEqual(next.id, previous.id);
    previous = next;
  }
});

test("会計は得・損・ぴったりを正しく判定する", () => {
  const gain = settleCourse(6240, 5000);
  assert.equal(gain.diff, 1240);
  assert.ok(gain.gained);
  const loss = settleCourse(4000, 5000);
  assert.equal(loss.diff, -1000);
  assert.ok(!loss.gained);
  assert.ok(settleCourse(5000, 5000).gained);
  assert.equal(formatYen(1240), "1,240円");
  assert.ok(COMBO_STEP > 0 && COMBO_BONUS > 0);
});
