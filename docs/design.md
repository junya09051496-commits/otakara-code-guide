# オタカラ探犬隊 コードガイド（自動で直る版） 設計（2026-12-11）

## ねらい
コードガイド（今は claude.ai の Artifact https://claude.ai/artifact/XcW9hrHKs83A8pGv9vVpCB）の「どのファイルの何行目に、どんなコードがあるか」が、ゲームのコードが変わるとずれていく。1日1回ゲームの置き場を読み直し、行番号とコードの行を自動で直す。

## ユーザーが決めたこと
- ユーザー自身の GitHub に、ガイド専用の公開の置き場を作り、GitHub Pages で公開する。
- ゲームの置き場（https://github.com/user-0517/HewProject 、非公開、main）には何も足さない・書き込まない。
- 見た目は今のガイドのまま（和（墨）の色）。誰でも見られるが、書き換えはできない（載るのはカードの行だけ）。

## 作り
- `data/cards.json`: 担当（ROLES）とカード（C）を今のガイドから移した物。カードは `{role, title, file, find, hl, what, ex, lineHint}`。`find` は今のガイドのコード行（この文字の行を探す）、`hl` は黄色にする部分、`lineHint` は今の行の書き方（`"12"`・`"66〜69"`・`"Camera_Update()"` など）。
- `scripts/build.mjs`: `node scripts/build.mjs --game <ゲームのフォルダ> --out site`。カードごとに、ファイルを探し（名前で。`GameServer/GameServer.cpp` のような道も）、文字コードを判定して読み（UTF-8 で読めなければ Shift-JIS＝CP932）、`find` と同じ行（前後の空白を除いて同じ）を探す。見つかれば行番号とその行の今の文字を入れる。範囲（`66〜69`）は始まりの行を探し、幅をそのままにする。見つからなければ「要確認」の印を付け、今のガイドの値をそのまま出す。ページ（`site/index.html`）に結果の JSON を埋めこみ、「コード: <コミットの短い id>（<日付>）時点」を出す。見つからなかったカードは標準出力と `$GITHUB_STEP_SUMMARY` に一覧を出す（失敗にはしない）。
- `template/index.html`: 今のガイドの HTML（和（墨）の色）から、カードの配列を外して JSON を読む形にした物。「行番号は 2026年12月11日時点」の文は、組み立てた時のコミットと日付に替える。
- `.github/workflows/update.yml`: 毎日 6:00（日本時間。cron `0 21 * * *`）と手動（workflow_dispatch）。ガイドの置き場を checkout → ゲームの置き場を Secret `GAME_REPO_TOKEN` で `game/` に depth 1 で checkout → node で組み立て → GitHub Pages に出す（actions/upload-pages-artifact と actions/deploy-pages）。権限は `contents: read`・`pages: write`・`id-token: write` だけ。
- ゲームのコードは置き場に入れない（`.gitignore` に `game/`）。トークンはログ・ページ・文書に出さない。
- `README.md`（日本語）: 置き場の作り方、トークン（classic の `repo`。持ち主が別の人の非公開の置き場は fine-grained では選べないため）、Secret の入れ方、Pages の Source を「GitHub Actions」にすること、手で動かす方法。
- テスト: `node --test`（探し方: 同じ行・空白の違い・Shift-JIS のファイル・範囲・見つからない・ファイルが無い）。
