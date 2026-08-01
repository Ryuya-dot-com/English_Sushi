# TypeBloom B1

CEFR B1レベルの英単語を、意味・例文・発音と一緒にタイピングして覚えるブラウザ教材です。学習記録はブラウザの `localStorage` に保存され、サーバーやアカウントは不要です。

## ローカルで確認

```bash
npm install
npm run dev
```

## GitHub Pagesで公開

1. このフォルダをGitHubリポジトリへpushします。
2. リポジトリの **Settings → Pages → Build and deployment** で、Sourceを **GitHub Actions** に設定します。
3. `main` ブランチへのpush後、同梱のワークフローが自動でビルド・公開します。

## 主な機能

- 見て入力する「練習」と、日本語から思い出す「チャレンジ」
- 寿司打風のタイムアタック「WORD SUSHI」— コースのお代を先に払い、レーンを流れる単語を打って元を取るゲームモード。逃した単語はそのまま復習セッションへ
- 分野・出題数の切り替え
- 正確さ、WPM、連続正解、学習済み単語の表示
- 間違えた単語だけの復習
- Web Speech APIによる発音再生（対応ブラウザのみ）
- PC・スマートフォン両対応

単語の選定は Cambridge English の B1 Preliminary Vocabulary List を参考にしています。レベルは語義や文脈によって変わるため、本教材ではB1学習者向けの用法を例文で示しています。
