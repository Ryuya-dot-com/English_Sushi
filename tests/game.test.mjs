import test from "node:test";
import assert from "node:assert/strict";
import {
  COMBO_BONUS,
  COMBO_STEP,
  COURSES,
  PLATE_TIERS,
  courseWords,
  createCoursePickers,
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

test("各コースの練習と本番は、同じ対象語を別々に一巡する", () => {
  for (const course of COURSES) {
    const pool = courseWords(WORDS, course);
    const expected = WORDS.filter(({ word }) => {
      if (course.id === "casual") return word.length <= 7;
      if (course.id === "premium") return word.length >= 8;
      return true;
    });
    assert.ok(pool.length > 0, course.id);
    assert.equal(pool.length, expected.length, course.id);
    const { practice, timed } = createCoursePickers(WORDS, course);
    assert.notEqual(practice, timed);
    const rehearsal = [];
    const game = [];
    for (let i = 0; i < expected.length; i++) {
      rehearsal.push(practice());
      game.push(timed());
    }
    assert.deepEqual(new Set(rehearsal), new Set(expected));
    assert.deepEqual(new Set(game), new Set(expected));
    assert.notEqual(practice().id, rehearsal.at(-1).id);
    assert.notEqual(timed().id, game.at(-1).id);
  }
});

test("練習は一巡後も同じ範囲から出題し、前の最後の語を続けて出さない", () => {
  for (const course of COURSES) {
    const { practice } = createCoursePickers(WORDS, course);
    const pool = courseWords(WORDS, course);
    const first = Array.from({ length: pool.length }, practice);
    const second = Array.from({ length: pool.length }, practice);
    assert.notEqual(second[0].id, first.at(-1).id);
    assert.deepEqual(new Set(second), new Set(pool));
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

test("同じ単語でも終盤ほど皿が速くなり、短縮率は最大28%になる", () => {
  for (const course of COURSES) {
    for (const { word } of courseWords(WORDS, course)) {
      const start = plateTravelMs(word, course);
      const middle = plateTravelMs(word, course, 0.5);
      const end = plateTravelMs(word, course, 1);
      assert.ok(start > middle && middle > end && end > 0, word);
      assert.ok(Math.abs(end - start * 0.72) <= 1, word);
    }
  }
});
