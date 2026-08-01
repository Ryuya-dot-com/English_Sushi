import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);

test("JavaScriptが参照する画面要素がHTMLに存在する", async () => {
  const [html, mainScript, gameScript] = await Promise.all([
    readFile(new URL("index.html", root), "utf8"),
    readFile(new URL("src/main.js", root), "utf8"),
    readFile(new URL("src/game.js", root), "utf8"),
  ]);
  const script = `${mainScript}\n${gameScript}`;
  const referencedIds = [...script.matchAll(/querySelector\("#([^"]+)"\)/g)].map((match) => match[1]);
  assert.ok(referencedIds.length > 20);
  for (const id of referencedIds) {
    assert.match(html, new RegExp(`id=["']${id}["']`), id);
  }
});

test("GitHub Pages公開ワークフローがdistを配信する", async () => {
  const workflow = await readFile(new URL(".github/workflows/pages.yml", root), "utf8");
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /path: dist/);
  assert.match(workflow, /actions\/deploy-pages@v4/);
});
