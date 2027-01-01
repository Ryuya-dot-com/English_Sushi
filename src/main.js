import { CATEGORY_LABELS, WORDS } from "./words.js";
import { createPicker, setupSushiGame } from "./game.js";
import { renderReview } from "./review.js";
import { isStudyPage, readSettings } from "./settings.js";
import { load, save } from "./storage.js";

const STORAGE_KEY = "typebloom-b1-progress-v1";
const SETTINGS_KEY = "typebloom-b1-settings-v1";
const courses = document.querySelector("#game-course-view");
const openGame = document.querySelector("#open-game");
const openStudy = document.querySelector("#open-study");
const rules = document.querySelector("#game-rules");
const study = document.querySelector("#study-view");
const result = document.querySelector("#result-view");
const records = document.querySelector("#records-view");
const navigation = document.querySelector("#navigation");
const options = document.querySelector("#settings");
const category = document.querySelector("#category-select");
const lengthSelect = document.querySelector("#length-select");
const modes = document.querySelector("#mode-control");
const target = document.querySelector("#target-word");
const input = document.querySelector("#typing-input");
const feedback = document.querySelector("#typing-feedback");
const speak = document.querySelector("#speak-word");
const hint = document.querySelector("#show-hint");
const skip = document.querySelector("#skip-word");
const progress = document.querySelector("#session-progress");
const review = document.querySelector("#review-mistakes");
const retry = document.querySelector("#start-again");
const reset = document.querySelector("#reset");
const recordStatus = document.querySelector("#record-status");

function loadProgress() {
  const data = load(STORAGE_KEY);
  return {
    ...data,
    mastered: Array.isArray(data.mastered) ? data.mastered : [],
    bestStreak: Number(data.bestStreak) || 0,
    activityDates: Array.isArray(data.activityDates) ? data.activityDates : [],
    dailyCounts: data.dailyCounts && typeof data.dailyCounts === "object" ? data.dailyCounts : {},
  };
}

let progressData = loadProgress();
let recordsReturn;
let settings = readSettings(location.search, load(SETTINGS_KEY));
let queue;
let index;
let reviewing;
let correct;
let streak;
let bestStreak;
let typed;
let matched;
let completed;
let startedAt;
let mistakes;
let wrongAttempts;
let hintLevel;
let nextTimer;

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDate(date, amount) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + amount);
  return copy;
}

function calculateDailyStreak() {
  const studied = new Set(progressData.activityDates);
  const today = new Date();
  let cursor = studied.has(localDate(today)) ? today : shiftDate(today, -1);
  let streak = 0;

  while (studied.has(localDate(cursor))) {
    streak += 1;
    cursor = shiftDate(cursor, -1);
  }
  return streak;
}

function recordWord() {
  const today = localDate();
  if (!progressData.activityDates.includes(today)) {
    progressData.activityDates.push(today);
    progressData.activityDates = progressData.activityDates.slice(-120);
  }
  progressData.dailyCounts[today] = (Number(progressData.dailyCounts[today]) || 0) + 1;
  const recentDates = Object.keys(progressData.dailyCounts).sort().slice(-120);
  progressData.dailyCounts = Object.fromEntries(
    recentDates.map((date) => [date, progressData.dailyCounts[date]]),
  );
  save(STORAGE_KEY, progressData);
}

function focusInput() {
  if (matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
}

function showView(view) {
  options.open = false;
  rules.open = false;
  courses.hidden = view !== courses;
  study.hidden = view !== study;
  result.hidden = view !== result;
  records.hidden = view !== records;
  navigation.inert = false;
  navigation.hidden = view === records;
  openGame.hidden = view === courses;
  openStudy.hidden = view !== courses;
  window.scrollTo(0, 0);
  if (view === study) focusInput();
  else view.querySelector("h1").focus({ preventScroll: true });
}

function showRecords() {
  recordsReturn = [courses, study, result].find((view) => !view.hidden);
  document.querySelector("#close-records").textContent =
    recordsReturn === courses ? "コースに戻る" : "単語学習に戻る";
  document.querySelector("#learned-stat").textContent = `${progressData.mastered.length} / ${WORDS.length}語`;
  document.querySelector("#daily-word-count").textContent = `${progressData.dailyCounts[localDate()] || 0}語`;
  document.querySelector("#daily-streak").textContent = `${calculateDailyStreak()}日`;
  document.querySelector("#best-streak").textContent = `${progressData.bestStreak}語`;
  reset.open = false;
  reset.hidden = !progressData.activityDates.length && !progressData.mastered.length && !progressData.bestStreak;
  recordStatus.textContent = "";
  showView(records);
}

function setFeedback(text = "", error = false) {
  feedback.textContent = text;
  input.setAttribute("aria-invalid", String(error));
}

function renderPrompt() {
  const entry = queue[index];
  const hidden = settings.mode === "challenge" && hintLevel < 2;
  const word = entry.word;
  const blank = hintLevel === 1
    ? word[0] + "_".repeat(word.length - 2) + word.at(-1)
    : "_".repeat(word.length);
  document.querySelector("#word-stage").classList.toggle("challenge", hidden);
  target.lang = hidden ? "ja" : "en";
  target.textContent = hidden ? entry.meaning : word;
  document.querySelector("#audio").hidden = hidden;
  document.querySelector("#pronunciation").textContent = hidden ? "" : entry.phonetic;
  document.querySelector("#word-meaning").textContent = hidden ? "" : entry.meaning;
  document.querySelector("#word-example").textContent = hidden
    ? entry.example.replace(new RegExp(`\\b${word}\\b`, "i"), blank)
    : entry.example;
  hint.hidden = !hidden;
  hint.textContent = hintLevel ? "答えを見る" : "最初と最後の文字を見る";
}

function renderWord() {
  nextTimer = null;
  navigation.inert = false;
  input.readOnly = false;
  input.value = "";
  wrongAttempts = 0;
  hintLevel = 0;
  setFeedback();
  renderPrompt();
  document.querySelector("#current-number").textContent = index + 1;
  document.querySelector("#session-total").textContent = queue.length;
  progress.max = queue.length;
  progress.value = index + 1;
}

function startSession(customWords) {
  clearTimeout(nextTimer);
  reviewing = !!customWords;
  const pool = customWords ?? WORDS.filter(
    (entry) => settings.category === "all" || entry.category === settings.category,
  );
  queue = Array.from({ length: reviewing ? pool.length : settings.length }, createPicker(pool));
  index = correct = streak = bestStreak = typed = matched = completed = 0;
  startedAt = null;
  mistakes = new Set();
  document.querySelector("#study-options").hidden = reviewing;
  document.querySelector("#review-options").hidden = !reviewing;
  renderWord();
  showView(study);
}

function finishSession() {
  nextTimer = null;
  document.querySelector("#result-title").textContent = reviewing ? "復習の結果" : "単語学習の結果";
  document.querySelector("#result-correct").textContent = correct;
  document.querySelector("#result-total").textContent = queue.length;
  const metrics = document.querySelector("#metrics");
  metrics.hidden = !typed;
  metrics.open = false;
  if (typed) {
    const minutes = Math.max((Date.now() - startedAt) / 60000, 1 / 60);
    document.querySelector("#result-accuracy").textContent = `${Math.round(matched / typed * 100)}%`;
    document.querySelector("#result-wpm").textContent = `${Math.round(completed / 5 / minutes)}語`;
    document.querySelector("#result-streak").textContent = `${bestStreak}語`;
  }
  retry.textContent = reviewing ? "単語学習に戻る" : "もう一度学習する";
  renderReview(document.querySelector("#result-mistake-list"), [...mistakes], review, retry);
  showView(result);
}

function advance(message) {
  input.readOnly = true;
  navigation.inert = true;
  hintLevel = 2;
  renderPrompt();
  setFeedback(message);
  nextTimer = window.setTimeout(() => {
    if (++index === queue.length) {
      finishSession();
    } else {
      renderWord();
      if (!options.open) focusInput();
    }
  }, 650);
}

function markForReview() {
  mistakes.add(queue[index]);
  streak = 0;
}

document.querySelector("#typing-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (nextTimer || study.hidden) return;
  const entry = queue[index];
  const answer = input.value.trim().toLowerCase();
  if (!answer) {
    setFeedback("英単語を入力してください", true);
    input.focus();
    return;
  }
  startedAt ??= Date.now();
  typed += answer.length;
  for (let i = 0; i < answer.length; i++) {
    if (answer[i] === entry.word[i]) matched++;
  }
  if (answer !== entry.word) {
    markForReview();
    wrongAttempts++;
    if (wrongAttempts === 2 && settings.mode === "challenge") {
      hintLevel = 2;
      renderPrompt();
    }
    setFeedback("つづりを確認してください", true);
    input.focus();
    input.select();
    return;
  }
  if (!wrongAttempts && !hintLevel) {
    correct++;
    streak++;
    bestStreak = Math.max(bestStreak, streak);
    progressData.bestStreak = Math.max(progressData.bestStreak, streak);
  }
  if (!progressData.mastered.includes(entry.id)) progressData.mastered.push(entry.id);
  completed += entry.word.length;
  recordWord();
  advance("正解");
});

input.addEventListener("input", () => {
  if (input.value) startedAt ??= Date.now();
  setFeedback();
});

skip.addEventListener("click", () => {
  if (nextTimer || study.hidden) return;
  markForReview();
  advance("復習に追加しました");
});

hint.addEventListener("click", () => {
  markForReview();
  hintLevel++;
  renderPrompt();
  setFeedback();
  input.focus();
});

speak.hidden = !("speechSynthesis" in window && "SpeechSynthesisUtterance" in window);
speak.addEventListener("click", () => {
  const entry = queue[index];
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(entry.word);
  utterance.lang = "en-GB";
  utterance.rate = 0.82;
  const voices = speechSynthesis.getVoices();
  const voice = voices.find((item) => item.lang === "en-GB") ?? voices.find((item) => item.lang === "en-US");
  if (voice) utterance.voice = voice;
  utterance.onerror = ({ error }) => {
    if (queue?.[index] === entry && !["interrupted", "canceled"].includes(error)) {
      setFeedback("発音を再生できませんでした");
    }
  };
  speechSynthesis.speak(utterance);
});

function applySettings({ push = false, resume = false } = {}) {
  const url = new URL(location.href);
  url.searchParams.delete("course");
  url.searchParams.set("view", "study");
  for (const [key, value] of Object.entries(settings)) url.searchParams.set(key, value);
  if (push) history.pushState(null, "", url);
  else history.replaceState(null, "", url);
  save(SETTINGS_KEY, settings);
  for (const button of modes.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === settings.mode));
  }
  category.value = settings.category;
  lengthSelect.value = settings.length;
  if (resume && queue) showView(study);
  else startSession();
}

for (const [value, label] of Object.entries(CATEGORY_LABELS)) {
  category.add(new Option(label, value));
}
modes.addEventListener("click", (event) => {
  const mode = event.target.dataset.mode;
  if (mode && mode !== settings.mode) {
    settings.mode = mode;
    applySettings({ push: true });
  }
});
category.addEventListener("change", () => {
  settings.category = category.value;
  applySettings({ push: true });
});
lengthSelect.addEventListener("change", () => {
  settings.length = Number(lengthSelect.value);
  applySettings({ push: true });
});

for (const eventName of ["click", "focusin"]) {
  document.addEventListener(eventName, (event) => {
    if (!options.contains(event.target)) options.open = false;
  });
}
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.isComposing || !document.querySelector("#game-screen").hidden) return;
  if (options.open) {
    options.open = false;
    options.querySelector("summary").focus();
  } else if (rules.open) {
    rules.open = false;
    rules.querySelector("summary").focus();
  } else if (!records.hidden && reset.open) {
    reset.open = false;
    reset.querySelector("summary").focus();
  } else if (!records.hidden) {
    showView(recordsReturn);
  } else if (!result.hidden) {
    startSession();
  }
});

document.querySelector("#open-records").addEventListener("click", showRecords);
document.querySelector("#close-records").addEventListener("click", () => showView(recordsReturn));
document.querySelector("#cancel-reset").addEventListener("click", () => {
  reset.open = false;
  reset.querySelector("summary").focus();
});
document.querySelector("#reset-progress").addEventListener("click", () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    recordStatus.textContent = "学習記録を消去できませんでした";
    return;
  }
  progressData = loadProgress();
  if (recordsReturn === courses) {
    queue = null;
    showView(courses);
  } else {
    startSession();
  }
  showRecords();
  recordStatus.textContent = "学習記録を消去しました";
});
retry.addEventListener("click", () => startSession());
review.addEventListener("click", () => startSession([...mistakes]));
document.querySelector("#leave-review").addEventListener("click", () => startSession());

const game = setupSushiGame({ words: WORDS, onWordEaten: recordWord });
openStudy.addEventListener("click", () => applySettings({ push: true, resume: true }));
openGame.addEventListener("click", () => {
  if (!result.hidden) queue = null;
  const url = new URL(location.href);
  for (const key of ["view", "mode", "category", "length"]) url.searchParams.delete(key);
  url.searchParams.set("course", courses.querySelector(":checked").value);
  history.pushState(null, "", url);
  showView(courses);
});

function openLocation() {
  game.closeScreen();
  clearTimeout(nextTimer);
  queue = null;
  const params = new URLSearchParams(location.search);
  game.selectCourse(params.get("course"));
  if (isStudyPage(params)) {
    settings = readSettings(params, load(SETTINGS_KEY));
    applySettings();
  } else {
    showView(courses);
  }
}

window.addEventListener("popstate", openLocation);
openLocation();
