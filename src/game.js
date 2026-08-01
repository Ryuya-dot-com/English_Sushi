const RECORDS_KEY = "typebloom-b1-sushi-v1";
const SPAWN_GAP_MS = 300;

export const COMBO_STEP = 5;
export const COMBO_BONUS = 250;

export const COURSES = [
  {
    id: "casual",
    label: "お手軽コース",
    price: 3000,
    seconds: 60,
    pace: 1.2,
    minLength: 0,
    maxLength: 7,
    band: "7文字まで",
    tagline: "短めの単語とゆったりレーンで肩ならし",
  },
  {
    id: "standard",
    label: "おすすめコース",
    price: 5000,
    seconds: 90,
    pace: 1.0,
    minLength: 0,
    maxLength: 99,
    band: "全50語",
    tagline: "B1の重要語をバランスよく味わう定番",
  },
  {
    id: "premium",
    label: "高級コース",
    price: 10000,
    seconds: 120,
    pace: 0.85,
    minLength: 8,
    maxLength: 99,
    band: "8文字以上",
    tagline: "長い単語と速いレーンに挑む上級者向け",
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

export function plateTravelMs(word, course) {
  return Math.round((2400 + word.length * 620) * course.pace);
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
  const gained = diff >= 0;
  const comment =
    diff >= 2000
      ? "大将もびっくりの食べっぷりです。ひとつ上のコースはいかがですか？"
      : gained
        ? "みごと元が取れました。ごちそうさまでした！"
        : diff >= -1500
          ? "あと数皿で元が取れます。逃した単語を復習して、もう一勝負！"
          : "焦らず正確に。学習モードで指ならしをしてから再挑戦しましょう。";
  return { diff, gained, comment };
}

export function setupSushiGame({ words, onWordEaten, onReviewRequest, onClose } = {}) {
  const el = {
    screen: document.querySelector("#game-screen"),
    open: document.querySelector("#open-game"),
    back: document.querySelector("#game-back"),
    courseView: document.querySelector("#game-course-view"),
    courseGrid: document.querySelector("#course-grid"),
    playView: document.querySelector("#game-play-view"),
    time: document.querySelector("#game-time"),
    timeBar: document.querySelector("#game-time-bar"),
    plates: document.querySelector("#game-plates"),
    yen: document.querySelector("#game-yen"),
    miss: document.querySelector("#game-miss"),
    comboCell: document.querySelector("#game-combo-cell"),
    combo: document.querySelector("#game-combo"),
    lane: document.querySelector("#sushi-lane"),
    plate: document.querySelector("#sushi-plate"),
    plateEmoji: document.querySelector("#plate-emoji"),
    platePrice: document.querySelector("#plate-price"),
    float: document.querySelector("#float-score"),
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
    resultKeys: document.querySelector("#game-result-keys"),
    resultMiss: document.querySelector("#game-result-miss"),
    resultSpeed: document.querySelector("#game-result-speed"),
    resultBest: document.querySelector("#game-result-best"),
    missedBox: document.querySelector("#game-missed"),
    missedList: document.querySelector("#game-missed-list"),
    retry: document.querySelector("#game-retry"),
    changeCourse: document.querySelector("#game-change-course"),
    reviewMissed: document.querySelector("#game-review-missed"),
  };
  if (!el.screen || !el.open) return;

  let records = { best: {} };
  try {
    const stored = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (stored && typeof stored.best === "object") records = { best: { ...stored.best } };
  } catch {
    // Records simply start fresh when storage is unavailable.
  }

  function saveRecords() {
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
    } catch {
      // Keep in-memory records when storage is unavailable.
    }
  }

  let state = "idle"; // idle | countdown | playing | over
  let lastCourse = null;
  let picker = null;
  let run = null;
  let plateWidth = 110;
  let floatTimer = 0;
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
    el.plate.hidden = true;
    el.countdown.hidden = true;
    el.float.hidden = true;
  }

  function showView(name) {
    el.courseView.hidden = name !== "course";
    el.playView.hidden = name !== "play";
    el.resultView.hidden = name !== "result";
  }

  function renderCourseCards() {
    el.courseGrid.replaceChildren();
    for (const course of COURSES) {
      const best = records.best[course.id];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "course-card";
      button.innerHTML = `
        <span class="course-name">${course.label}</span>
        <strong class="course-price">${course.price.toLocaleString("ja-JP")}<small>円</small></strong>
        <span class="course-spec">${course.seconds}秒 · ${course.band}</span>
        <span class="course-tagline">${course.tagline}</span>
        <span class="course-best">${best ? `自己ベスト ${formatYen(best)}` : "未挑戦"}</span>`;
      button.addEventListener("click", () => startRun(course));
      el.courseGrid.append(button);
    }
  }

  function openScreen() {
    el.screen.hidden = false;
    document.body.classList.add("is-game-open");
    renderCourseCards();
    showView("course");
    state = "idle";
  }

  function closeScreen() {
    cleanupRun();
    state = "idle";
    el.screen.hidden = true;
    document.body.classList.remove("is-game-open");
    onClose?.();
  }

  function backAction() {
    if (state === "countdown" || state === "playing") {
      cleanupRun();
      state = "idle";
      renderCourseCards();
      showView("course");
      return;
    }
    if (!el.resultView.hidden) {
      state = "idle";
      renderCourseCards();
      showView("course");
      return;
    }
    closeScreen();
  }

  function resetHud(course) {
    el.time.textContent = course.seconds.toFixed(1);
    el.timeBar.style.width = "100%";
    el.timeBar.classList.remove("is-low");
    el.plates.textContent = "0";
    el.yen.textContent = formatYen(0);
    el.miss.textContent = "0";
    el.comboCell.hidden = true;
    el.letters.replaceChildren();
    el.meaning.textContent = "よーい…";
    el.plate.hidden = true;
    el.float.hidden = true;
  }

  function startRun(course) {
    cleanupRun();
    lastCourse = course;
    picker = createPicker(courseWords(words, course));
    run = {
      course,
      eaten: 0,
      plates: 0,
      miss: 0,
      correctKeys: 0,
      streak: 0,
      missed: new Map(),
      word: null,
      typed: 0,
      wordHadMiss: false,
      travel: 0,
      wordStart: 0,
      endAt: 0,
      plateX: 0,
      rafId: 0,
      timers: new Set(),
    };
    state = "countdown";
    showView("play");
    resetHud(course);
    el.keyInput.value = "";
    el.keyInput.focus({ preventScroll: true });

    const steps = ["3", "2", "1", "スタート！"];
    el.countdown.hidden = false;
    steps.forEach((step, index) => {
      after(index * 620, () => {
        el.countdownNumber.textContent = step;
        el.countdownNumber.classList.remove("is-pop");
        void el.countdownNumber.offsetWidth;
        el.countdownNumber.classList.add("is-pop");
      });
    });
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
    el.keyInput.focus({ preventScroll: true });
  }

  function nextWord(now) {
    const entry = picker();
    run.word = entry;
    run.typed = 0;
    run.wordHadMiss = false;
    run.travel = plateTravelMs(entry.word, run.course);
    run.wordStart = now + SPAWN_GAP_MS;

    const tier = plateFor(entry.word);
    el.plate.className = `sushi-plate is-${tier.tier}`;
    el.plateEmoji.textContent = tier.emoji;
    el.platePrice.textContent = `${tier.price}円`;
    el.plate.hidden = false;
    positionPlate(0);
    plateWidth = el.plate.offsetWidth || plateWidth;

    el.letters.replaceChildren();
    [...entry.word].forEach((letter, index) => {
      const cell = document.createElement("span");
      cell.textContent = letter;
      if (index === 0) cell.classList.add("is-current");
      el.letters.append(cell);
    });
    el.meaning.textContent = entry.meaning;
  }

  function positionPlate(progress) {
    const laneWidth = el.lane.clientWidth;
    const x = laneWidth - progress * (laneWidth + plateWidth);
    run.plateX = x;
    el.plate.style.left = `${x}px`;
    el.plate.classList.toggle("is-hurry", progress > 0.72);
  }

  function renderTime(remainMs) {
    const total = run.course.seconds * 1000;
    el.time.textContent = (remainMs / 1000).toFixed(1);
    el.timeBar.style.width = `${(remainMs / total) * 100}%`;
    el.timeBar.classList.toggle("is-low", remainMs <= 10000);
  }

  function frame(now) {
    if (state !== "playing") return;
    const remain = run.endAt - now;
    if (remain <= 0) {
      finishRun();
      return;
    }
    renderTime(remain);
    if (run.word) {
      const progress = (now - run.wordStart) / run.travel;
      if (progress >= 1) {
        escapePlate();
      } else {
        positionPlate(Math.max(progress, 0));
      }
    }
    run.rafId = window.requestAnimationFrame(frame);
  }

  function updateHud() {
    el.plates.textContent = String(run.plates);
    el.yen.textContent = formatYen(run.eaten);
    el.miss.textContent = String(run.miss);
  }

  function updateCombo() {
    el.comboCell.hidden = run.streak < 2;
    el.combo.textContent = `${run.streak}皿`;
  }

  function floatText(text, kind) {
    el.float.textContent = text;
    el.float.className = `float-score ${kind}`;
    const laneWidth = el.lane.clientWidth;
    el.float.style.left = `${Math.min(Math.max(run.plateX, 12), laneWidth - 120)}px`;
    el.float.hidden = false;
    void el.float.offsetWidth;
    el.float.classList.add("is-live");
    window.clearTimeout(floatTimer);
    floatTimer = window.setTimeout(() => {
      el.float.hidden = true;
    }, 720);
  }

  function eatPlate() {
    const entry = run.word;
    run.word = null;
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
    updateHud();
    updateCombo();
    floatText(gain > tier.price ? `+${gain}円 コンボ！` : `+${gain}円`, "is-gain");
    onWordEaten?.(entry);

    el.plate.classList.remove("is-hurry");
    el.plate.classList.add("is-eaten");
    after(340, () => {
      el.plate.classList.remove("is-eaten");
      el.plate.hidden = true;
      if (state === "playing") nextWord(performance.now());
    });
  }

  function escapePlate() {
    const entry = run.word;
    run.word = null;
    run.missed.set(entry.id, entry);
    run.streak = 0;
    updateCombo();
    floatText(`${entry.word} …逃した`, "is-lost");
    el.plate.hidden = true;
    after(180, () => {
      if (state === "playing") nextWord(performance.now());
    });
  }

  function handleChar(char) {
    if (state !== "playing" || !run.word) return;
    const lower = char.toLowerCase();
    if (!/^[a-z]$/.test(lower)) return;
    const target = run.word.word;
    const cells = el.letters.children;
    if (lower === target[run.typed]) {
      cells[run.typed]?.classList.remove("is-current", "is-miss");
      cells[run.typed]?.classList.add("is-done");
      run.typed += 1;
      run.correctKeys += 1;
      if (run.typed === target.length) {
        eatPlate();
      } else {
        cells[run.typed]?.classList.add("is-current");
      }
    } else {
      run.miss += 1;
      run.wordHadMiss = true;
      run.streak = 0;
      updateHud();
      updateCombo();
      const current = cells[run.typed];
      if (current) {
        current.classList.remove("is-miss");
        void current.offsetWidth;
        current.classList.add("is-miss");
      }
      el.letters.classList.remove("is-shake");
      void el.letters.offsetWidth;
      el.letters.classList.add("is-shake");
    }
  }

  function finishRun() {
    state = "over";
    cleanupRun();
    const { course } = run;
    const settle = settleCourse(run.eaten, course.price);
    el.resultHeadline.innerHTML = settle.gained
      ? settle.diff === 0
        ? "ぴったり、<em>元通り</em>。"
        : `${formatYen(settle.diff)}分、<em>お得</em>！`
      : `${formatYen(-settle.diff)}分の<em>お勉強代</em>…`;
    el.resultSummary.textContent =
      `${course.label}（${formatYen(course.price)}）で ${run.plates}皿・${formatYen(run.eaten)}分を完食。${settle.comment}`;
    el.resultPlates.textContent = String(run.plates);
    el.resultKeys.textContent = String(run.correctKeys);
    el.resultMiss.textContent = String(run.miss);
    el.resultSpeed.innerHTML = `${(run.correctKeys / course.seconds).toFixed(1)}<small>キー/秒</small>`;

    const previousBest = Number(records.best[course.id]) || 0;
    const isNewBest = run.eaten > previousBest;
    if (isNewBest) {
      records.best[course.id] = run.eaten;
      saveRecords();
    }
    el.resultBest.hidden = !isNewBest || run.eaten === 0;

    const missed = [...run.missed.values()];
    el.missedList.replaceChildren();
    for (const entry of missed) {
      const chip = document.createElement("span");
      chip.textContent = `${entry.word}（${entry.meaning}）`;
      el.missedList.append(chip);
    }
    el.missedBox.hidden = missed.length === 0;
    el.reviewMissed.disabled = missed.length === 0;
    el.reviewMissed.textContent = missed.length ? `逃した${missed.length}語を復習` : "逃した単語なし！";
    showView("result");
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
  el.retry.addEventListener("click", () => lastCourse && startRun(lastCourse));
  el.changeCourse.addEventListener("click", () => {
    state = "idle";
    renderCourseCards();
    showView("course");
  });
  el.reviewMissed.addEventListener("click", () => {
    const missed = run ? [...run.missed.values()] : [];
    if (!missed.length) return;
    closeScreen();
    onReviewRequest?.(missed);
  });

  el.keyInput.addEventListener("beforeinput", (event) => {
    if (event.inputType === "insertText" && event.data) {
      event.preventDefault();
      for (const char of event.data) handleChar(char);
    } else if (event.inputType && event.inputType.startsWith("insertComposition")) {
      showImeNote();
    }
  });
  el.keyInput.addEventListener("compositionstart", showImeNote);
  el.keyInput.addEventListener("compositionend", () => {
    el.keyInput.value = "";
  });
  el.keyInput.addEventListener("input", () => {
    el.keyInput.value = "";
  });

  window.addEventListener("keydown", (event) => {
    if (el.screen.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      backAction();
      return;
    }
    if (state !== "playing") return;
    if (event.key === " ") {
      event.preventDefault();
      return;
    }
    if (document.activeElement === el.keyInput) return;
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      handleChar(event.key);
      el.keyInput.focus({ preventScroll: true });
    }
  });

  el.playView.addEventListener("pointerdown", () => {
    if (state === "playing" || state === "countdown") {
      window.setTimeout(() => el.keyInput.focus({ preventScroll: true }), 0);
    }
  });
  window.addEventListener("focus", () => {
    if (!el.screen.hidden && state === "playing") el.keyInput.focus({ preventScroll: true });
  });
}
