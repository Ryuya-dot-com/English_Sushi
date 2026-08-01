import "./style.css";
import { CATEGORY_LABELS, WORDS } from "./words.js";
import { setupSushiGame } from "./game.js";
import { answersMatch, makeQueue, matchingCharacters, normalizeAnswer } from "./lesson.js";
import { EXAMPLE_TYPE_LABELS, examplesFor, selectExample } from "./examples.js";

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
  orderSelect: document.querySelector("#order-select"),
  reshuffle: document.querySelector("#reshuffle-session"),
  exampleTypeField: document.querySelector("#example-type-field"),
  exampleTypeSelect: document.querySelector("#example-type-select"),
  typingLabel: document.querySelector(".typing-head label"),
  typingHint: document.querySelector(".typing-head span"),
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
  resultUnit: document.querySelector("#result-unit"),
  resultAccuracy: document.querySelector("#result-accuracy"),
  resultWpm: document.querySelector("#result-wpm"),
  resultStreak: document.querySelector("#result-streak"),
  resultMessage: document.querySelector("#result-message"),
  resultMistakes: document.querySelector("#result-mistakes"),
  resultMistakeList: document.querySelector("#result-mistake-list"),
  startAgain: document.querySelector("#start-again"),
  reviewMistakes: document.querySelector("#review-mistakes"),
  openLibrary: document.querySelector("#open-library"),
  libraryDialog: document.querySelector("#library-dialog"),
  closeLibrary: document.querySelector("#close-library"),
  librarySearch: document.querySelector("#library-search"),
  libraryCategory: document.querySelector("#library-category"),
  libraryCount: document.querySelector("#library-count"),
  libraryList: document.querySelector("#library-list"),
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
  order: "random",
  exampleType: "random",
});

let queue = [];
let sessionExamples = [];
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

function isSentenceMode() {
  return settings.mode === "sentence";
}

function currentTarget() {
  const word = currentWord();
  return isSentenceMode() ? currentExample().text : word.word;
}

function currentExample() {
  return sessionExamples[currentIndex] ?? selectExample(currentWord(), "standard");
}

function makeExampleMarkup(word, text, hidden) {
  const index = text.toLowerCase().indexOf(word.word.toLowerCase());
  if (index === -1) return text;
  const before = text.slice(0, index);
  const match = text.slice(index, index + word.word.length);
  const after = text.slice(index + word.word.length);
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
  const typed = isSentenceMode() ? elements.input.value : elements.input.value.trim().toLowerCase();
  const target = currentTarget();
  const revealLetters = settings.mode === "practice" || isSentenceMode() || hintLevel >= 2;
  elements.letterGuide.classList.toggle("is-sentence-guide", isSentenceMode());
  elements.letterGuide.replaceChildren();

  [...target].forEach((letter, index) => {
    const cell = document.createElement("span");
    const showHintLetter = hintLevel === 1 && (index === 0 || index === target.length - 1);
    const visibleLetter = revealLetters || showHintLetter ? letter : "•";
    cell.textContent = visibleLetter === " " ? "·" : visibleLetter;
    cell.classList.toggle("is-space", letter === " ");

    if (typed[index]) {
      if (revealLetters) {
        cell.classList.add(
          normalizeAnswer(typed[index]) === normalizeAnswer(letter) ? "is-match" : "is-mismatch",
        );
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
  const exampleText = isSentenceMode() ? currentExample().text : word.example;
  hintLevel = 2;
  elements.target.textContent = word.word;
  elements.target.classList.remove("is-masked-word");
  elements.target.setAttribute("aria-label", word.word);
  elements.speak.hidden = false;
  elements.pronunciation.textContent = word.phonetic;
  elements.example.innerHTML = makeExampleMarkup(word, exampleText, false);
  elements.showHint.classList.add("is-hidden");
  renderLetterGuide();
}

function renderWord() {
  const word = currentWord();
  if (!word) return;

  const challenge = settings.mode === "challenge";
  const sentence = isSentenceMode();
  const activeExample = sentence ? currentExample() : selectExample(word, "standard");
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
  elements.example.innerHTML = makeExampleMarkup(word, activeExample.text, challenge);
  elements.category.textContent = sentence
    ? `${activeExample.label} · ${CATEGORY_LABELS[word.category]}`
    : CATEGORY_LABELS[word.category];
  elements.promptLabel.textContent = challenge
    ? "日本語の意味に合う単語は？"
    : sentence
      ? `${activeExample.label}例文をそのまま入力`
      : "この単語を入力";
  elements.showHint.classList.toggle("is-hidden", !challenge);
  elements.exampleTypeField.hidden = !sentence;
  elements.showHint.textContent = "1文字ヒントを見る";
  elements.currentNumber.textContent = String(currentIndex + 1).padStart(2, "0");
  elements.sessionTotal.textContent = String(queue.length);
  elements.progress.style.width = `${((currentIndex + 1) / queue.length) * 100}%`;
  elements.progressTrack.setAttribute("aria-valuemax", String(queue.length));
  elements.progressTrack.setAttribute("aria-valuenow", String(currentIndex + 1));
  elements.input.value = "";
  elements.input.disabled = false;
  elements.input.rows = sentence ? 3 : 1;
  elements.form.classList.toggle("is-sentence-mode", sentence);
  elements.typingLabel.textContent = sentence ? "TYPE THE SENTENCE" : "TYPE HERE";
  elements.typingHint.textContent = sentence
    ? "大文字・連続空白は判定に影響しません"
    : "大文字・小文字はどちらでもOK";
  elements.input.classList.remove("is-correct", "is-wrong");
  elements.input.setAttribute(
    "aria-label",
    challenge ? "英単語の答え" : sentence ? "表示された英語例文を入力" : `${word.word}を入力`,
  );
  currentHadMistake = false;
  transitioning = false;
  renderLetterGuide();
  setFeedback(sentence ? "例文を入力して Enter" : "単語を入力して Enter");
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
  queue = makeQueue(pool, count, {
    order: customWords ? "random" : settings.order,
    mastered: progressData.mastered,
  });
  sessionExamples = queue.map((word) => selectExample(word, settings.exampleType));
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
  completedCharacters += currentTarget().length;
  recordDailyWord();
  saveProgress();

  revealCurrentWord();
  elements.input.classList.add("is-correct");
  elements.input.disabled = true;
  setFeedback(
    isSentenceMode() ? `Great sentence! 「${word.meaning}」` : `Correct! 「${word.meaning}」`,
    "success",
  );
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
    setFeedback(
      isSentenceMode()
        ? "赤い文字の位置を確認して、例文をもう一度入力しましょう"
        : `${answer || "（未入力）"} → つづりを確認して、もう一度`,
      "error",
    );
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
  const answer = elements.input.value;
  const target = currentTarget();
  if (!normalizeAnswer(answer)) {
    setFeedback(isSentenceMode() ? "例文を入力してください" : "単語を入力してください", "error");
    elements.input.focus();
    return;
  }
  if (!startedAt) startedAt = Date.now();
  typedCharacters += normalizeAnswer(answer).length;
  matchedCharacters += matchingCharacters(answer, target);

  if (answersMatch(answer, target)) {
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
  elements.resultUnit.textContent = isSentenceMode() ? "sentences" : "words";
  elements.startAgain.textContent = isSentenceMode() ? "もう一度例文練習" : "もう一度練習";
  elements.resultAccuracy.textContent = `${getAccuracy()}%`;
  elements.resultWpm.textContent = String(getWpm());
  elements.resultStreak.textContent = String(sessionBestStreak);
  const scoreRate = sessionCorrect / queue.length;
  elements.resultMessage.textContent = isSentenceMode()
    ? scoreRate >= 0.8
      ? "例文のリズムを正確につかめています。声に出して読むと、さらに定着します。"
      : "長い文は意味のかたまりごとに区切って入力すると、正確さが上がります。"
    : scoreRate >= 0.9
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

function speakWord(text) {
  if (!("speechSynthesis" in window)) {
    showToast("このブラウザでは音声再生を利用できません");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-GB";
  utterance.rate = 0.82;
  const voice = window.speechSynthesis
    .getVoices()
    .find((candidate) => candidate.lang.startsWith("en-GB") || candidate.lang.startsWith("en-US"));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

function speakCurrentWord() {
  speakWord(currentWord().word);
}

function renderLibrary() {
  const query = normalizeAnswer(elements.librarySearch.value);
  const category = elements.libraryCategory.value;
  const filtered = WORDS
    .filter((word) => category === "all" || word.category === category)
    .filter((word) => {
      if (!query) return true;
      const exampleText = examplesFor(word).map((example) => example.text).join(" ");
      return normalizeAnswer(`${word.word} ${word.meaning} ${exampleText}`).includes(query);
    })
    .sort((left, right) => left.word.localeCompare(right.word, "en"));

  elements.libraryCount.textContent = String(filtered.length);
  elements.libraryList.replaceChildren();

  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "library-empty";
    empty.textContent = "条件に合う単語がありません。検索語や分野を変えてみてください。";
    elements.libraryList.append(empty);
    return;
  }

  for (const word of filtered) {
    const learned = progressData.mastered.includes(word.id);
    const examples = examplesFor(word);
    const article = document.createElement("article");
    article.className = `library-entry${learned ? " is-learned" : ""}`;
    article.dataset.wordId = word.id;
    article.innerHTML = `
      <div class="library-word-row">
        <div><strong>${word.word}</strong><small>${word.phonetic}</small></div>
        <span>${learned ? "✓ 学習済み" : CATEGORY_LABELS[word.category]}</span>
      </div>
      <p class="library-meaning">${word.meaning}</p>
      <div class="library-examples">
        ${examples.map((example) => `
          <div class="library-example-row">
            <div><span>${example.label}</span><p>${example.text}</p></div>
            <button type="button" data-library-action="sentence" data-example-type="${example.type}">入力</button>
          </div>`).join("")}
      </div>
      <div class="library-entry-actions">
        <button type="button" data-library-action="speak">♪ 発音</button>
        <button type="button" data-library-action="word">単語を練習</button>
      </div>`;
    elements.libraryList.append(article);
  }
}

function openLibrary() {
  renderLibrary();
  elements.libraryDialog.showModal();
  window.setTimeout(() => elements.librarySearch.focus(), 30);
}

function closeLibrary() {
  if (elements.libraryDialog.open) elements.libraryDialog.close();
}

elements.form.addEventListener("submit", submitAnswer);
elements.skip.addEventListener("click", skipWord);
elements.speak.addEventListener("click", speakCurrentWord);
elements.openLibrary.addEventListener("click", openLibrary);
elements.closeLibrary.addEventListener("click", closeLibrary);
elements.librarySearch.addEventListener("input", renderLibrary);
elements.libraryCategory.addEventListener("change", renderLibrary);
elements.libraryList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-library-action]");
  const article = event.target.closest("[data-word-id]");
  if (!button || !article) return;
  const word = WORDS.find((entry) => entry.id === article.dataset.wordId);
  if (!word) return;
  const action = button.dataset.libraryAction;
  if (action === "speak") {
    speakWord(word.word);
    return;
  }
  settings.mode = action === "sentence" ? "sentence" : "practice";
  if (action === "sentence" && button.dataset.exampleType) {
    settings.exampleType = button.dataset.exampleType;
    elements.exampleTypeSelect.value = settings.exampleType;
  }
  saveSettings();
  updateModeButtons();
  closeLibrary();
  startSession([word]);
  document.querySelector(".study-layout").scrollIntoView({ block: "start" });
  showToast(action === "sentence" ? `${word.word} の例文を入力します` : `${word.word} を練習します`);
});
elements.libraryDialog.addEventListener("click", (event) => {
  if (event.target === elements.libraryDialog) closeLibrary();
});

elements.input.addEventListener("input", () => {
  if (!startedAt && elements.input.value) startedAt = Date.now();
  elements.input.classList.remove("is-wrong");
  const value = normalizeAnswer(elements.input.value);
  const target = normalizeAnswer(currentTarget());
  renderLetterGuide();
  if (!value) {
    setFeedback(isSentenceMode() ? "例文を入力して Enter" : "単語を入力して Enter");
  } else if (isSentenceMode()) {
    setFeedback(
      target.startsWith(value)
        ? `${Math.min(value.length, target.length)} / ${target.length}文字を入力中`
        : "赤い文字の位置を確認しましょう",
      target.startsWith(value) ? "neutral" : "error",
    );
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

elements.input.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  elements.form.requestSubmit();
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
  const modeMessages = {
    practice: "練習モードに切り替えました",
    challenge: "チャレンジモードに切り替えました",
    sentence: "例文タイピングに切り替えました",
  };
  showToast(modeMessages[settings.mode]);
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

elements.orderSelect.addEventListener("change", () => {
  settings.order = elements.orderSelect.value;
  saveSettings();
  startSession();
  showToast(`${elements.orderSelect.selectedOptions[0].textContent}で出題します`);
});

elements.exampleTypeSelect.addEventListener("change", () => {
  settings.exampleType = elements.exampleTypeSelect.value;
  saveSettings();
  startSession();
  const label = settings.exampleType === "random"
    ? "3種類をランダム"
    : `${EXAMPLE_TYPE_LABELS[settings.exampleType]}例文`;
  showToast(`${label}で出題します`);
});

elements.reshuffle.addEventListener("click", () => {
  settings.order = "random";
  elements.orderSelect.value = "random";
  saveSettings();
  startSession();
  showToast("新しい順番にシャッフルしました");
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

settings.mode = ["practice", "challenge", "sentence"].includes(settings.mode)
  ? settings.mode
  : "practice";
settings.category = ["all", ...Object.keys(CATEGORY_LABELS)].includes(settings.category)
  ? settings.category
  : "all";
settings.length = [10, 20, 30].includes(Number(settings.length)) ? Number(settings.length) : 10;
settings.order = ["random", "unlearned", "alphabetical"].includes(settings.order)
  ? settings.order
  : "random";
settings.exampleType = ["random", ...Object.keys(EXAMPLE_TYPE_LABELS)].includes(settings.exampleType)
  ? settings.exampleType
  : "random";
elements.categorySelect.value = settings.category;
elements.lengthSelect.value = String(settings.length);
elements.orderSelect.value = settings.order;
elements.exampleTypeSelect.value = settings.exampleType;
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
    settings.mode = "practice";
    saveSettings();
    updateModeButtons();
    startSession(missedWords);
    showToast(`ゲームで逃した${missedWords.length}語を復習します`);
  },
  onClose: () => {
    window.setTimeout(() => elements.input.focus({ preventScroll: true }), 30);
  },
});
