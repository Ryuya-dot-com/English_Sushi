import { CATEGORY_LABELS } from "./words.js";

export function readSettings(search, saved = {}) {
  const params = new URLSearchParams(search);
  const mode = params.get("mode") ?? saved.mode;
  const category = params.get("category") ?? saved.category;
  const length = params.get("length") ?? saved.length;
  return {
    mode: mode === "challenge" ? "challenge" : "practice",
    category: Object.hasOwn(CATEGORY_LABELS, category) ? String(category) : "all",
    length: ["10", "20", "30"].includes(String(length)) ? Number(length) : 10,
  };
}
