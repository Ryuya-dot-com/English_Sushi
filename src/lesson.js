export function shuffleItems(items, random = Math.random) {
  const output = [...items];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [output[index], output[swapIndex]] = [output[swapIndex], output[index]];
  }
  return output;
}

function orderedBatch(pool, order, mastered, random) {
  if (order === "alphabetical") {
    return [...pool].sort((left, right) => left.word.localeCompare(right.word, "en"));
  }
  const shuffled = shuffleItems(pool, random);
  if (order === "unlearned") {
    const learned = new Set(mastered);
    return shuffled.sort((left, right) => Number(learned.has(left.id)) - Number(learned.has(right.id)));
  }
  return shuffled;
}

export function makeQueue(
  pool,
  count,
  { order = "random", mastered = [], random = Math.random } = {},
) {
  if (!Array.isArray(pool) || pool.length === 0 || count <= 0) return [];
  const result = [];
  while (result.length < count) {
    const batch = orderedBatch(pool, order, mastered, random);
    if (result.length && batch.length > 1 && result.at(-1).id === batch[0].id) {
      [batch[0], batch[1]] = [batch[1], batch[0]];
    }
    result.push(...batch);
  }
  return result.slice(0, count);
}

export function normalizeAnswer(value) {
  return String(value)
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("en");
}

export function answersMatch(answer, target) {
  return normalizeAnswer(answer) === normalizeAnswer(target);
}

export function matchingCharacters(answer, target) {
  const normalizedAnswer = normalizeAnswer(answer);
  const normalizedTarget = normalizeAnswer(target);
  let matches = 0;
  for (let index = 0; index < normalizedAnswer.length; index += 1) {
    if (normalizedAnswer[index] === normalizedTarget[index]) matches += 1;
  }
  return matches;
}
