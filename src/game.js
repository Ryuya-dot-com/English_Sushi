import { renderReview } from "./review.js";
import { load, save } from "./storage.js";

const RECORDS_KEY = "typebloom-b1-sushi-v1";
const PLATE_WARNING_MS = 1500;

export const COMBO_STEP = 5;
export const COMBO_BONUS = 250;

export const COURSES = [
  {
    id: "casual",
    label: "お手軽",
    price: 3000,
    seconds: 60,
    pace: 1.2,
    minLength: 0,
    maxLength: 7,
    band: "7文字まで",
  },
  {
    id: "standard",
    label: "標準",
    price: 5000,
    seconds: 90,
    pace: 1.0,
    minLength: 0,
    maxLength: 99,
    band: "すべての単語",
  },
  {
    id: "premium",
    label: "上級",
    price: 10000,
    seconds: 120,
    pace: 0.85,
    minLength: 8,
    maxLength: 99,
    band: "8文字以上",
  },
];

export const PLATE_TIERS = [
  { tier: "blue", maxLength: 6, price: 150, emoji: "🍣" },
  { tier: "red", maxLength: 8, price: 240, emoji: "🍤" },
  { tier: "silver", maxLength: 10, price: 340, emoji: "🍥" },
  { tier: "gold", maxLength: Infinity, price: 500, emoji: "🦪" },
];

export function plateFor(word) {
  return PLATE_TIERS.find((tier) => word.length <= tier.maxLength);
}

export function plateTravelMs(word, course, elapsedFraction = 0) {
  // Keep the pace fixed for a given plate, then speed up the next one.
  const pace = course.pace * (1 - 0.28 * elapsedFraction);
  return Math.round((1800 + word.length * 460) * pace);
}

function secondsLeft(ms) {
  return (Math.ceil(ms / 100) / 10).toFixed(1);
}

export function courseWords(words, course) {
  const filtered = words.filter(
    (entry) => entry.word.length >= course.minLength && entry.word.length <= course.maxLength,
  );
  return filtered.length >= 8 ? filtered : [...words];
}

export function createPicker(pool, random = Math.random) {
  let deck = [];
  let lastId = null;
  return () => {
    if (!deck.length) {
      deck = [...pool];
      for (let index = deck.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));
        [deck[index], deck[swapIndex]] = [deck[swapIndex], deck[index]];
      }
      if (deck.length > 1 && deck[deck.length - 1].id === lastId) {
        [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
      }
    }
    const word = deck.pop();
    lastId = word.id;
    return word;
  };
}

export function formatYen(value) {
  return `${value.toLocaleString("ja-JP")}円`;
}

export function settleCourse(eaten, price) {
  const diff = eaten - price;
  return { diff, gained: diff >= 0 };
}

export function setupSushiGame({ words, onWordEaten, onReviewRequest, onClose } = {}) {
  const el = {
    shell: document.querySelector(".app-shell"),
    screen: document.querySelector("#game-screen"),
    menu: document.querySelector("#menu"),
    open: document.querySelector("#open-game"),
    back: document.querySelector("#game-back"),
    courseView: document.querySelector("#game-course-view"),
    courseGrid: document.querySelector("#course-grid"),
    rules: document.querySelector("#game-rules"),
    playView: document.querySelector("#game-play-view"),
    time: document.querySelector("#game-time"),
    timeBar: document.querySelector("#game-time-bar"),
    goal: document.querySelector("#game-goal"),
    yen: document.querySelector("#game-yen"),
    combo: document.querySelector("#game-combo"),
    lane: document.querySelector("#sushi-lane"),
    plate: document.querySelector("#sushi-plate"),
    plateEmoji: document.querySelector("#plate-emoji"),
    platePrice: document.querySelector("#plate-price"),
    plateBar: document.querySelector("#plate-time-bar"),
    plateTime: document.querySelector("#plate-time"),
    plateClock: document.querySelector("#plate-clock"),
    feedback: document.querySelector("#plate-feedback"),
    letters: document.querySelector("#game-letters"),
    meaning: document.querySelector("#game-meaning"),
    imeNote: document.querySelector("#game-ime-note"),
    countdown: document.querySelector("#game-countdown"),
    countdownNumber: document.querySelector("#game-countdown-number"),
    keyInput: document.querySelector("#game-key-input"),
    resultView: document.querySelector("#game-result-view"),
    resultHeadline: document.querySelector("#game-result-headline"),
    resultSummary: document.querySelector("#game-result-summary"),
    resultPlates: document.querySelector("#game-result-plates"),
    resultMiss: document.querySelector("#game-result-miss"),
    resultBest: document.querySelector("#game-result-best"),
    missedList: document.querySelector("#game-missed-list"),
    retry: document.querySelector("#game-retry"),
    changeCourse: document.querySelector("#game-change-course"),
    reviewMissed: document.querySelector("#game-review-missed"),
  };
  if (!el.screen || !el.open) return;

  const records = { best: { ...load(RECORDS_KEY).best } };
  let state = "idle"; // idle | countdown | playing | over
  let run = null;
  let laneWidth = 0;
  let plateWidth = 0;
  let imeTimer = 0;

  function after(ms, fn) {
    const id = window.setTimeout(() => {
      run?.timers.delete(id);
      fn();
    }, ms);
    run?.timers.add(id);
  }

  function cleanupRun() {
    if (!run) return;
    window.cancelAnimationFrame(run.rafId);
    for (const id of run.timers) window.clearTimeout(id);
    run.timers.clear();
    window.clearTimeout(imeTimer);
    el.imeNote.hidden = true;
    el.plate.hidden = true;
    el.countdown.hidden = true;
  }

  function showView(name, focusTarget) {
    el.courseView.hidden = name !== "course";
    el.playView.hidden = name !== "play";
    el.resultView.hidden = name !== "result";
    el.back.textContent = name === "play" ? "コースに戻る" : "練習に戻る";
    el.screen.scrollTop = 0;
    focusTarget.focus({ preventScroll: true });
  }

  function showCourses() {
    cleanupRun();
    state = "idle";
    run = null;
    el.rules.open = false;
    el.courseGrid.replaceChildren();
    for (const course of COURSES) {
      const best = Number(records.best[course.id]);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "course-card";
      button.innerHTML = `
        <span class="course-name">${course.label}</span>
        <strong class="course-price">${formatYen(course.price)}</strong>
        <span class="course-band">${course.band}</span>
        <span class="course-duration">${course.seconds}秒</span>
        ${best > 0 ? `<span class="course-best">自己ベスト ${formatYen(best)}</span>` : ""}`;
      button.addEventListener("click", () => startRun(course));
      el.courseGrid.append(button);
    }
    showView("course", el.courseView.querySelector("h2"));
  }

  function openScreen() {
    el.shell.inert = true;
    el.screen.hidden = false;
    document.body.classList.add("is-game-open");
    showCourses();
  }

  function closeScreen() {
    if (el.screen.hidden) return;
    cleanupRun();
    state = "idle";
    run = null;
    el.screen.hidden = true;
    el.shell.inert = false;
    document.body.classList.remove("is-game-open");
    el.open.focus({ preventScroll: true });
    if (document.activeElement !== el.open) el.menu.focus({ preventScroll: true });
    onClose?.();
  }

  function backAction() {
    if (!el.playView.hidden) showCourses();
    else closeScreen();
  }

  function resetHud(course) {
    el.time.textContent = course.seconds.toFixed(1);
    el.timeBar.style.width = "100%";
    el.playView.classList.remove("is-low", "is-urgent");
    el.plateClock.hidden = true;
    el.feedback.textContent = "";
    el.plateBar.style.transform = "scaleX(0)";
    el.goal.textContent = formatYen(course.price);
    el.yen.textContent = formatYen(0);
    updateCombo();
    el.letters.replaceChildren();
    el.meaning.textContent = "";
    el.plate.hidden = true;
  }

  function startRun(course) {
    cleanupRun();
    run = {
      course,
      picker: createPicker(courseWords(words, course)),
      eaten: 0,
      plates: 0,
      miss: 0,
      streak: 0,
      missed: new Map(),
      word: null,
      typed: 0,
      wordHadMiss: false,
      travel: 0,
      plateEnd: 0,
      endAt: 0,
      rafId: 0,
      timers: new Set(),
    };
    state = "countdown";
    resetHud(course);
    el.keyInput.value = "";
    showView("play", el.keyInput);

    const steps = ["3", "2", "1", "スタート！"];
    el.countdown.hidden = false;
    el.countdownNumber.textContent = steps[0];
    for (let i = 1; i < steps.length; i++) {
      after(i * 620, () => {
        el.countdownNumber.textContent = steps[i];
      });
    }
    after(steps.length * 620, () => {
      el.countdown.hidden = true;
      beginPlay();
    });
  }

  function beginPlay() {
    state = "playing";
    const now = performance.now();
    run.endAt = now + run.course.seconds * 1000;
    nextWord(now);
    run.rafId = window.requestAnimationFrame(frame);
  }

  function nextWord(now) {
    const entry = run.picker();
    run.word = entry;
    run.typed = 0;
    run.wordHadMiss = false;
    const elapsed = 1 - (run.endAt - now) / (run.course.seconds * 1000);
    run.travel = plateTravelMs(entry.word, run.course, elapsed);
    run.plateEnd = now + run.travel;
    el.feedback.textContent = "";
    el.plateClock.hidden = false;

    const tier = plateFor(entry.word);
    el.plate.className = `sushi-plate is-${tier.tier}`;
    el.plateEmoji.textContent = tier.emoji;
    el.platePrice.textContent = `${tier.price}円`;
    el.plate.hidden = false;

    el.letters.replaceChildren();
    [...entry.word].forEach((letter, index) => {
      const cell = document.createElement("span");
      cell.textContent = letter;
      if (index === 0) cell.classList.add("is-current");
      el.letters.append(cell);
    });
    el.meaning.textContent = entry.meaning;
    measureLane();
    renderPlate(now);
  }

  function measureLane() {
    if (el.plate.hidden) return;
    laneWidth = el.lane.clientWidth;
    plateWidth = el.plate.offsetWidth;
  }

  function renderPlate(now) {
    // A final plate cannot outlast the course.
    const remaining = Math.min(run.plateEnd, run.endAt) - now;
    const fraction = Math.min(1, remaining / run.travel);
    el.plate.style.translate = `${(laneWidth - plateWidth) * fraction}px`;
    el.plateBar.style.transform = `scaleX(${fraction})`;
    const seconds = secondsLeft(remaining);
    if (el.plateTime.textContent !== seconds) el.plateTime.textContent = seconds;
    el.playView.classList.toggle("is-urgent", remaining <= PLATE_WARNING_MS);
  }

  // Inputs can arrive after a deadline but before the next animation frame.
  function checkTime(now) {
    if (now >= run.endAt) {
      if (run.word && (run.plateEnd <= run.endAt || run.typed || run.wordHadMiss)) {
        run.missed.set(run.word.id, run.word);
      }
      finishRun();
      return false;
    }
    if (run.word && now >= run.plateEnd) escapePlate();
    return true;
  }

  function frame(now) {
    if (state !== "playing" || !checkTime(now)) return;
    const remain = run.endAt - now;
    const seconds = secondsLeft(remain);
    if (el.time.textContent !== seconds) {
      el.time.textContent = seconds;
      el.timeBar.style.width = `${remain / (run.course.seconds * 1000) * 100}%`;
      el.playView.classList.toggle("is-low", remain <= 10000);
    }
    if (run.word) renderPlate(now);
    run.rafId = window.requestAnimationFrame(frame);
  }

  function updateCombo() {
    el.combo.textContent = `${run.streak}皿`;
  }

  function endPlate(message, taken) {
    run.word = null;
    updateCombo();
    el.plateClock.hidden = true;
    el.feedback.textContent = message;
    el.feedback.classList.toggle("is-lost", !taken);
    el.plateBar.style.transform = "scaleX(0)";
    el.plate.classList.toggle("is-eaten", taken);
    el.plate.hidden = !taken;
    after(340, () => {
      const now = performance.now();
      if (now < run.endAt) nextWord(now);
    });
  }

  function eatPlate() {
    const entry = run.word;
    const tier = plateFor(entry.word);
    let gain = tier.price;
    run.plates += 1;
    if (!run.wordHadMiss) {
      run.streak += 1;
      if (run.streak % COMBO_STEP === 0) gain += COMBO_BONUS;
    } else {
      run.streak = 0;
    }
    run.eaten += gain;
    el.yen.textContent = formatYen(run.eaten);
    endPlate(`+${gain}円`, true);
    onWordEaten?.(entry);
  }

  function escapePlate() {
    run.missed.set(run.word.id, run.word);
    run.streak = 0;
    endPlate("取り逃し", false);
  }

  function handleChar(char) {
    if (state !== "playing" || !checkTime(performance.now()) || !run.word) return;
    const lower = char.toLowerCase();
    if (!/^[a-z]$/.test(lower)) return;
    const target = run.word.word;
    const cells = el.letters.children;
    if (lower === target[run.typed]) {
      cells[run.typed]?.classList.remove("is-current", "is-miss");
      cells[run.typed]?.classList.add("is-done");
      run.typed += 1;
      if (run.typed === target.length) {
        eatPlate();
      } else {
        cells[run.typed]?.classList.add("is-current");
      }
    } else {
      run.miss += 1;
      run.wordHadMiss = true;
      run.streak = 0;
      updateCombo();
      cells[run.typed]?.classList.add("is-miss");
    }
  }

  function finishRun() {
    state = "over";
    cleanupRun();
    const { course } = run;
    const { diff } = settleCourse(run.eaten, course.price);
    el.resultHeadline.textContent =
      diff < 0 ? "目標まであと" : diff === 0 ? "目標を達成" : "目標を超えた金額";
    el.resultSummary.textContent = formatYen(diff === 0 ? run.eaten : Math.abs(diff));
    el.resultPlates.textContent = String(run.plates);
    el.resultMiss.textContent = String(run.miss);

    const previousBest = Number(records.best[course.id]) || 0;
    const isNewBest = run.eaten > previousBest;
    if (isNewBest) {
      records.best[course.id] = run.eaten;
      save(RECORDS_KEY, records);
    }
    el.resultBest.hidden = !isNewBest || run.eaten === 0;

    const missed = [...run.missed.values()];
    renderReview(el.missedList, missed, el.reviewMissed, el.retry);
    showView("result", el.resultHeadline);
  }

  function showImeNote() {
    el.imeNote.hidden = false;
    window.clearTimeout(imeTimer);
    imeTimer = window.setTimeout(() => {
      el.imeNote.hidden = true;
    }, 2800);
  }

  el.open.addEventListener("click", openScreen);
  el.back.addEventListener("click", backAction);
  el.retry.addEventListener("click", () => startRun(run.course));
  el.changeCourse.addEventListener("click", showCourses);
  el.reviewMissed.addEventListener("click", () => {
    const missed = run ? [...run.missed.values()] : [];
    if (!missed.length) return;
    closeScreen();
    onReviewRequest?.(missed);
  });

  el.keyInput.addEventListener("compositionstart", showImeNote);
  el.keyInput.addEventListener("compositionend", () => {
    el.keyInput.value = "";
  });
  el.keyInput.addEventListener("input", (event) => {
    if (event.isComposing) return;
    if (event.inputType === "insertText") {
      for (const char of el.keyInput.value) handleChar(char);
    }
    el.keyInput.value = "";
  });

  window.addEventListener("keydown", (event) => {
    if (el.screen.hidden || event.defaultPrevented || event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (event.repeat) return;
      if (!el.courseView.hidden && el.rules.open) {
        el.rules.open = false;
        el.rules.querySelector("summary").focus();
      } else {
        backAction();
      }
      return;
    }
    if (state !== "playing" || document.activeElement === el.keyInput) return;
    if (/^[a-z]$/i.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      handleChar(event.key);
      el.keyInput.focus({ preventScroll: true });
    }
  });

  el.playView.addEventListener("click", () => {
    el.keyInput.focus({ preventScroll: true });
  });
  window.addEventListener("resize", measureLane);

  return closeScreen;
}
