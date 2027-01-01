export function renderReview(list, words, review, retry) {
  list.replaceChildren();
  list.hidden = review.hidden = !words.length;
  review.classList.toggle("primary-action", !!words.length);
  retry.classList.toggle("primary-action", !words.length);
  if (!words.length) return;

  const title = document.createElement("h3");
  title.textContent = "復習する単語";
  const rows = document.createElement("dl");
  list.append(title, rows);
  for (const { word, meaning } of words) {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const definition = document.createElement("dd");
    term.lang = "en";
    term.textContent = word;
    definition.textContent = meaning;
    row.append(term, definition);
    rows.append(row);
  }

  if (words.length <= 3) return;
  const more = document.createElement("button");
  more.type = "button";
  const toggle = (expanded) => {
    for (const row of rows.querySelectorAll("div:nth-child(n+4)")) row.hidden = !expanded;
    more.setAttribute("aria-expanded", String(expanded));
    more.textContent = expanded ? "表示を減らす" : "残りの単語を表示";
  };
  toggle(false);
  more.addEventListener("click", () => toggle(more.getAttribute("aria-expanded") === "false"));
  list.append(more);
}
