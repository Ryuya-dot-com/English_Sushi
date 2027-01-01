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

test("Pagesのサブディレクトリ内からスタイルとスクリプトを読み込める", async () => {
  const html = await readFile(new URL("index.html", root), "utf8");
  const page = new URL("https://ryuya-dot-com.github.io/English_Sushi/");
  const css = html.match(/<link rel="stylesheet" href="([^"]+)"/)?.[1];
  const js = html.match(/<script type="module" src="([^"]+)"/)?.[1];
  for (const file of [css, js]) {
    assert.ok(file);
    assert.ok(new URL(file, page).href.startsWith(page.href));
    assert.ok((await readFile(new URL(file, root))).length);
  }
});
