import "./style.css";
import { CATEGORY_LABELS, WORDS } from "./words.js";
import { setupSushiGame } from "./game.js";

const STORAGE_KEY = "typebloom-b1-progress-v1";
const SETTINGS_KEY = "typebloom-b1-settings-v1";

const elements = {
  form: document.querySelector("#typing-form"),
  input: document.querySelector("#typing-input"),
  feedback: document.querySelector("#typing-feedback"),
  target: document.querySelector("#target-word"),
  pronunciation: document.querySelector("#pronunciation"),
  meaning: document.querySelector("#word-meaning"),
  example: document.querySelector("#word-example"),
  category: document.querySelector("#word-category"),
  promptLabel: document.querySelector("#prompt-label"),
  showHint: document.querySelector("#show-hint"),
  speak: document.querySelector("#speak-word"),
  skip: document.querySelector("#skip-word"),
  modeControl: document.querySelector("#mode-control"),
  categorySelect: document.querySelector("#category-select"),
  lengthSelect: document.querySelector("#length-select"),
  currentNumber: document.querySelector("#current-number"),
  sessionTotal: document.querySelector("#session-total"),
  progress: document.querySelector("#session-progress"),
  progressTrack: document.querySelector(".progress-track"),
  letterGuide: document.querySelector("#letter-guide"),
  accuracy: document.querySelector("#accuracy-stat"),
  wpm: document.querySelector("#wpm-stat"),
  streak: document.querySelector("#streak-stat"),
  learned: document.querySelector("#learned-stat"),
  dailyStreak: document.querySelector("#daily-streak"),
  dailyWordCount: document.querySelector("#daily-word-count"),
  dailyGoalProgress: document.querySelector("#daily-goal-progress"),
  dailyGoalTrack: document.querySelector(".goal-track"),
  weekDots: document.querySelector("#week-dots"),
  reset: document.querySelector("#reset-progress"),
  resultDialog: document.querySelector("#result-dialog"),
  closeResult: document.querySelector("#close-result"),
  resultCorrect: document.querySelector("#result-correct"),
  resultTotal: document.querySelector("#result-total"),
  resultAccuracy: document.querySelector("#result-accuracy"),
  resultWpm: document.querySelector("#result-wpm"),
  resultStreak: document.querySelector("#result-streak"),
  resultMessage: document.querySelector("#result-message"),
  resultMistakes: document.querySelector("#result-mistakes"),
  resultMistakeList: document.querySelector("#result-mistake-list"),
  startAgain: document.querySelector("#start-again"),
  reviewMistakes: document.querySelector("#review-mistakes"),
  toast: document.querySelector("#toast"),
};

const initialProgress = {
  mastered: [],
  bestStreak: 0,
  totalWords: 0,
  sessions: 0,
  activityDates: [],
  dailyCounts: {},
};

function readJSON(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? { ...fallback, ...JSON.parse(value) } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

let progressData = readJSON(STORAGE_KEY, initialProgress);
progressData.mastered = Array.isArray(progressData.mastered) ? progressData.mastered : [];
progressData.activityDates = Array.isArray(progressData.activityDates) ? progressData.activityDates : [];
progressData.dailyCounts = progressData.dailyCounts && typeof progressData.dailyCounts === "object"
  ? progressData.dailyCounts
  : {};
let settings = readJSON(SETTINGS_KEY, {
  mode: "practice",
  category: "all",
  length: 10,
});

let queue = [];
let currentIndex = 0;
let sessionCorrect = 0;
let sessionStreak = 0;
let sessionBestStreak = 0;
let typedCharacters = 0;
let matchedCharacters = 0;
let completedCharacters = 0;
let startedAt = null;
let currentHadMistake = false;
let currentWrongAttempts = 0;
let hintLevel = 0;
let transitioning = false;
let sessionMistakes = new Set();
let lastMistakeIds = [];
let toastTimer = null;

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressData));
  } catch {
    // Storage can be unavailable in strict privacy modes; the lesson still works.
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Keep the current in-memory setting when storage is unavailable.
  }
}

function shuffle(items) {
  const output = [...items];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [output[index], output[swapIndex]] = [output[swapIndex], output[index]];
  }
  return output;
}

function makeQueue(pool, count) {
  const result = [];
  while (result.length < count) {
    const batch = shuffle(pool);
    if (result.length && batch.length > 1 && result.at(-1).id === batch[0].id) {
      [batch[0], batch[1]] = [batch[1], batch[0]];
    }
    result.push(...batch);
  }
  return result.slice(0, count);
}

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

function recordDailyWord() {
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
}

function currentWord() {
  return queue[currentIndex];
}

function makeExampleMarkup(word, hidden) {
  const index = word.example.toLowerCase().indexOf(word.word.toLowerCase());
  if (index === -1) return word.example;
  const before = word.example.slice(0, index);
  const match = word.example.slice(index, index + word.word.length);
  const after = word.example.slice(index + word.word.length);
  return hidden
    ? `${before}<strong>${"_".repeat(Math.max(5, word.word.length))}</strong>${after}`
    : `${before}<strong>${match}</strong>${after}`;
}

function maskedWordText(word, level = 0) {
  return [...word]
    .map((letter, index) => {
      if (level > 0 && (index === 0 || index === word.length - 1)) return letter;
      return "•";
    })
    .join(" ");
}

function renderLetterGuide() {
  const word = currentWord();
  if (!word) return;
  const typed = elements.input.value.trim().toLowerCase();
  const revealLetters = settings.mode === "practice" || hintLevel >= 2;
  elements.letterGuide.replaceChildren();

  [...word.word].forEach((letter, index) => {
    const cell = document.createElement("span");
    const showHintLetter = hintLevel === 1 && (index === 0 || index === word.word.length - 1);
    cell.textContent = revealLetters || showHintLetter ? letter : "•";

    if (typed[index]) {
      if (revealLetters) {
        cell.classList.add(typed[index] === letter ? "is-match" : "is-mismatch");
      } else {
        cell.classList.add("is-filled");
      }
    } else if (index === typed.length) {
      cell.classList.add("is-current");
    }
    elements.letterGuide.append(cell);
  });
}

function setFeedback(message, type = "neutral") {
  elements.feedback.textContent = message;
  elements.feedback.classList.toggle("is-success", type === "success");
  elements.feedback.classList.toggle("is-error", type === "error");
}

function getAccuracy() {
  if (!typedCharacters) return 100;
  return Math.round((matchedCharacters / typedCharacters) * 100);
}

function getWpm() {
  if (!startedAt || completedCharacters === 0) return 0;
  const minutes = Math.max((Date.now() - startedAt) / 60000, 1 / 60);
  return Math.round(completedCharacters / 5 / minutes);
}

function renderWeek() {
  const studied = new Set(progressData.activityDates);
  const labels = ["日", "月", "火", "水", "木", "金", "土"];
  elements.weekDots.replaceChildren();

  for (let offset = -6; offset <= 0; offset += 1) {
    const date = shiftDate(new Date(), offset);
    const dot = document.createElement("span");
    dot.className = `week-dot${studied.has(localDate(date)) ? " is-done" : ""}`;
    dot.textContent = labels[date.getDay()];
    dot.title = `${localDate(date)}${studied.has(localDate(date)) ? "：学習済み" : ""}`;
    elements.weekDots.append(dot);
  }
}

function renderStats() {
  const todayCount = Number(progressData.dailyCounts[localDate()]) || 0;
  const dailyPercent = Math.min((todayCount / 10) * 100, 100);
  elements.accuracy.innerHTML = `${getAccuracy()}<small>%</small>`;
  elements.wpm.textContent = String(getWpm());
  elements.streak.textContent = String(sessionStreak);
  elements.learned.textContent = String(progressData.mastered.length);
  elements.dailyStreak.textContent = String(calculateDailyStreak());
  elements.dailyWordCount.textContent = String(todayCount);
  elements.dailyGoalProgress.style.width = `${dailyPercent}%`;
  elements.dailyGoalTrack.setAttribute("aria-valuenow", String(Math.min(todayCount, 10)));
  renderWeek();
}

function revealCurrentWord() {
  const word = currentWord();
  hintLevel = 2;
  elements.target.textContent = word.word;
  elements.target.classList.remove("is-masked-word");
  elements.target.setAttribute("aria-label", word.word);
  elements.speak.hidden = false;
  elements.pronunciation.textContent = word.phonetic;
  elements.example.innerHTML = makeExampleMarkup(word, false);
  elements.showHint.classList.add("is-hidden");
  renderLetterGuide();
}

function renderWord() {
  const word = currentWord();
  if (!word) return;

  const challenge = settings.mode === "challenge";
  currentWrongAttempts = 0;
  hintLevel = 0;
  elements.target.textContent = challenge ? maskedWordText(word.word) : word.word;
  elements.target.classList.toggle("is-masked-word", challenge);
  elements.target.setAttribute(
    "aria-label",
    challenge ? `${word.word.length}文字の英単語` : word.word,
  );
  elements.speak.hidden = challenge;
  elements.pronunciation.textContent = challenge ? "つづりを思い出して入力" : word.phonetic;
  elements.meaning.textContent = word.meaning;
  elements.example.innerHTML = makeExampleMarkup(word, challenge);
  elements.category.textContent = CATEGORY_LABELS[word.category];
  elements.promptLabel.textContent = challenge ? "日本語の意味に合う単語は？" : "この単語を入力";
  elements.showHint.classList.toggle("is-hidden", !challenge);
  elements.showHint.textContent = "1文字ヒントを見る";
  elements.currentNumber.textContent = String(currentIndex + 1).padStart(2, "0");
  elements.sessionTotal.textContent = String(queue.length);
  elements.progress.style.width = `${((currentIndex + 1) / queue.length) * 100}%`;
  elements.progressTrack.setAttribute("aria-valuemax", String(queue.length));
  elements.progressTrack.setAttribute("aria-valuenow", String(currentIndex + 1));
  elements.input.value = "";
  elements.input.disabled = false;
  elements.input.classList.remove("is-correct", "is-wrong");
  elements.input.setAttribute("aria-label", challenge ? "英単語の答え" : `${word.word}を入力`);
  currentHadMistake = false;
  transitioning = false;
  renderLetterGuide();
  setFeedback("単語を入力して Enter");
  window.setTimeout(() => elements.input.focus({ preventScroll: true }), 30);
}

function updateModeButtons() {
  elements.modeControl.querySelectorAll("button").forEach((button) => {
    const active = button.dataset.mode === settings.mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function startSession(customWords = null) {
  if (elements.resultDialog.open) elements.resultDialog.close();
  const pool = customWords ?? WORDS.filter(
    (word) => settings.category === "all" || word.category === settings.category,
  );
  const count = customWords ? customWords.length : Number(settings.length);
  queue = makeQueue(pool, count);
  currentIndex = 0;
  sessionCorrect = 0;
  sessionStreak = 0;
  sessionBestStreak = 0;
  typedCharacters = 0;
  matchedCharacters = 0;
  completedCharacters = 0;
  startedAt = null;
  currentHadMistake = false;
  transitioning = false;
  sessionMistakes = new Set();
  renderWord();
  renderStats();
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("is-visible"), 2600);
}

function countMatchingCharacters(answer, target) {
  let matches = 0;
  for (let index = 0; index < answer.length; index += 1) {
    if (answer[index] === target[index]) matches += 1;
  }
  return matches;
}

function goToNextWord() {
  if (currentIndex >= queue.length - 1) {
    finishSession();
    return;
  }
  currentIndex += 1;
  renderWord();
}

function handleCorrectAnswer(word) {
  if (!currentHadMistake) sessionCorrect += 1;
  sessionStreak += 1;
  sessionBestStreak = Math.max(sessionBestStreak, sessionStreak);
  progressData.bestStreak = Math.max(progressData.bestStreak, sessionStreak);
  progressData.totalWords += 1;
  if (!progressData.mastered.includes(word.id)) progressData.mastered.push(word.id);
  completedCharacters += word.word.length;
  recordDailyWord();
  saveProgress();

  revealCurrentWord();
  elements.input.classList.add("is-correct");
  elements.input.disabled = true;
  setFeedback(`Correct! 「${word.meaning}」`, "success");
  renderStats();

  transitioning = true;
  window.setTimeout(goToNextWord, 650);
}

function handleWrongAnswer(word, answer) {
  currentHadMistake = true;
  currentWrongAttempts += 1;
  sessionStreak = 0;
  sessionMistakes.add(word.id);
  elements.input.classList.remove("is-correct");
  elements.input.classList.add("is-wrong");
  if (settings.mode === "challenge" && currentWrongAttempts < 2) {
    setFeedback(`惜しい！ ${word.word.length}文字です。ヒントを使うこともできます`, "error");
  } else {
    if (settings.mode === "challenge") revealCurrentWord();
    setFeedback(`${answer || "（未入力）"} → つづりを確認して、もう一度`, "error");
  }
  renderLetterGuide();
  renderStats();
  window.setTimeout(() => {
    elements.input.classList.remove("is-wrong");
    elements.input.select();
  }, 260);
}

function submitAnswer(event) {
  event.preventDefault();
  if (transitioning) return;
  const word = currentWord();
  const answer = elements.input.value.trim().toLowerCase();
  if (!answer) {
    setFeedback("単語を入力してください", "error");
    elements.input.focus();
    return;
  }
  if (!startedAt) startedAt = Date.now();
  typedCharacters += answer.length;
  matchedCharacters += countMatchingCharacters(answer, word.word.toLowerCase());

  if (answer === word.word.toLowerCase()) {
    handleCorrectAnswer(word);
  } else {
    handleWrongAnswer(word, answer);
  }
}

function skipWord() {
  if (transitioning) return;
  const word = currentWord();
  currentHadMistake = true;
  sessionStreak = 0;
  sessionMistakes.add(word.id);
  revealCurrentWord();
  setFeedback(`${word.word} を復習リストに追加しました`, "error");
  renderStats();
  transitioning = true;
  window.setTimeout(goToNextWord, 650);
}

function finishSession() {
  transitioning = false;
  lastMistakeIds = [...sessionMistakes];
  progressData.sessions += 1;
  saveProgress();
  elements.resultCorrect.textContent = String(sessionCorrect);
  elements.resultTotal.textContent = String(queue.length);
  elements.resultAccuracy.textContent = `${getAccuracy()}%`;
  elements.resultWpm.textContent = String(getWpm());
  elements.resultStreak.textContent = String(sessionBestStreak);
  const scoreRate = sessionCorrect / queue.length;
  elements.resultMessage.textContent = scoreRate >= 0.9
    ? "すばらしい精度です。次はチャレンジモードで定着を確かめましょう。"
    : scoreRate >= 0.7
      ? "いいリズムです。迷った単語をもう一度入力すると記憶が安定します。"
      : "まずは正確さを優先しましょう。間違い語だけの短い復習がおすすめです。";
  elements.resultMistakeList.replaceChildren();
  for (const id of lastMistakeIds) {
    const word = WORDS.find((entry) => entry.id === id);
    if (!word) continue;
    const chip = document.createElement("span");
    chip.textContent = word.word;
    elements.resultMistakeList.append(chip);
  }
  elements.resultMistakes.hidden = lastMistakeIds.length === 0;
  elements.reviewMistakes.disabled = lastMistakeIds.length === 0;
  elements.reviewMistakes.textContent = lastMistakeIds.length
    ? `間違い${lastMistakeIds.length}語を復習`
    : "間違いなし！";
  elements.resultDialog.showModal();
}

function reviewLastMistakes() {
  const reviewWords = lastMistakeIds
    .map((id) => WORDS.find((word) => word.id === id))
    .filter(Boolean);
  if (!reviewWords.length) return;
  startSession(reviewWords);
}

function speakCurrentWord() {
  if (!("speechSynthesis" in window)) {
    showToast("このブラウザでは音声再生を利用できません");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(currentWord().word);
  utterance.lang = "en-GB";
  utterance.rate = 0.82;
  const voice = window.speechSynthesis
    .getVoices()
    .find((candidate) => candidate.lang.startsWith("en-GB") || candidate.lang.startsWith("en-US"));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

elements.form.addEventListener("submit", submitAnswer);
elements.skip.addEventListener("click", skipWord);
elements.speak.addEventListener("click", speakCurrentWord);

elements.input.addEventListener("input", () => {
  if (!startedAt && elements.input.value) startedAt = Date.now();
  elements.input.classList.remove("is-wrong");
  const value = elements.input.value.trim().toLowerCase();
  const target = currentWord().word.toLowerCase();
  renderLetterGuide();
  if (!value) {
    setFeedback("単語を入力して Enter");
  } else if (settings.mode === "challenge" && hintLevel < 2) {
    setFeedback(
      value.length > target.length
        ? `${target.length}文字の単語です`
        : `${value.length} / ${target.length}文字を入力中`,
      value.length > target.length ? "error" : "neutral",
    );
  } else if (target.startsWith(value)) {
    setFeedback(value === target ? "Enterで判定します" : "いい調子。そのまま続けてください");
  } else {
    setFeedback("つづりが違うようです。落ち着いて確認しましょう", "error");
  }
});

elements.showHint.addEventListener("click", () => {
  const word = currentWord();
  currentHadMistake = true;
  sessionStreak = 0;
  sessionMistakes.add(word.id);
  if (hintLevel === 0) {
    hintLevel = 1;
    elements.target.textContent = maskedWordText(word.word, hintLevel);
    elements.pronunciation.textContent = `最初の文字は “${word.word[0]}”`;
    elements.showHint.textContent = "答えを表示する";
    setFeedback("最初と最後の文字を表示しました。もう一度考えてみましょう");
    renderLetterGuide();
  } else {
    revealCurrentWord();
    setFeedback("単語を見て、もう一度タイプしましょう");
  }
  renderStats();
  elements.input.focus();
});

elements.modeControl.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-mode]");
  if (!button || button.dataset.mode === settings.mode) return;
  settings.mode = button.dataset.mode;
  saveSettings();
  updateModeButtons();
  startSession();
  showToast(settings.mode === "practice" ? "練習モードに切り替えました" : "チャレンジモードに切り替えました");
});

elements.categorySelect.addEventListener("change", () => {
  settings.category = elements.categorySelect.value;
  saveSettings();
  startSession();
  showToast(`${elements.categorySelect.selectedOptions[0].textContent}から出題します`);
});

elements.lengthSelect.addEventListener("change", () => {
  settings.length = Number(elements.lengthSelect.value);
  saveSettings();
  startSession();
});

elements.reset.addEventListener("click", () => {
  const confirmed = window.confirm("学習済み単語・連続学習日数など、すべての記録をリセットしますか？");
  if (!confirmed) return;
  progressData = { ...initialProgress, mastered: [], activityDates: [], dailyCounts: {} };
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // The in-memory reset above is enough when storage is unavailable.
  }
  startSession();
  showToast("学習記録をリセットしました");
});

elements.startAgain.addEventListener("click", () => startSession());
elements.reviewMistakes.addEventListener("click", reviewLastMistakes);
elements.closeResult.addEventListener("click", () => {
  elements.resultDialog.close();
  startSession();
});

elements.resultDialog.addEventListener("click", (event) => {
  if (event.target === elements.resultDialog) {
    elements.resultDialog.close();
    startSession();
  }
});

elements.resultDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  elements.resultDialog.close();
  startSession();
});

settings.mode = ["practice", "challenge"].includes(settings.mode) ? settings.mode : "practice";
settings.category = ["all", ...Object.keys(CATEGORY_LABELS)].includes(settings.category)
  ? settings.category
  : "all";
settings.length = [10, 20, 30].includes(Number(settings.length)) ? Number(settings.length) : 10;
elements.categorySelect.value = settings.category;
elements.lengthSelect.value = String(settings.length);
updateModeButtons();
startSession();

setupSushiGame({
  words: WORDS,
  onWordEaten: () => {
    progressData.totalWords += 1;
    recordDailyWord();
    saveProgress();
    renderStats();
  },
  onReviewRequest: (missedWords) => {
    startSession(missedWords);
    showToast(`ゲームで逃した${missedWords.length}語を復習します`);
  },
  onClose: () => {
    window.setTimeout(() => elements.input.focus({ preventScroll: true }), 30);
  },
});
