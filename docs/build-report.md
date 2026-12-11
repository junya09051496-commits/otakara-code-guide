# 作業の報告：コードガイド（自動で直る版）（2026-12-11）

設計書 `docs/design.md` のとおりに作りました。ブランチは `feature/auto-update`（main / master には入れていません）。GitHub の置き場は作っていません。push もリモートの追加もしていません。ブラウザも開いていません。

## 1. 元にしたガイド

- claude.ai の Artifact（slug `f7e727f7-…`）を `read_artifact` で読みました。**途中で、公開中の版 `1796957534-6ab3` が出ました**（指示役から連絡あり）。読み直して、次の差分を取りこんでいます。
  - 上の帯の「行番号は…時点」の文（コミット a0e0388 の文）
  - 画面の切り替わり「ロビー」の説明（「R で準備、リーダーが Enter で開始」）
  - 通信の担当のファイル（Lobby.cpp の説明と Game.cpp の行を追加）
  - Game.cpp のカード2枚の行番号（55・73）と説明の行（51行目）
  - 通信のカード2枚の追加（「ロビーからゲームへ移る」Lobby.cpp:1095・「ゲームが動き出す合図」Game.cpp:129）
  - 注意の文「オンラインはまだ途中」
- 取りこんだあとの行数は 371 行で、Artifact の `total_lines`（371）と同じです。カードは **44 枚**（指示役の数と同じ）、担当は 6 つ。
- Artifact は直していません・出し直していません。

## 2. 作った・変えたファイル

| ファイル | 中身 |
| --- | --- |
| `template/index.html` | Artifact の HTML をそのまま写した物（和（墨）の色・書体・全部の節・script）。変えた所は下の 3 章 |
| `data/cards.json` | `roles`（6）と `cards`（44）。カードは `{role, title, file, find, hl, what, ex, lineHint}`。Artifact の配列から機械で取り出したので、文字は一字も変えていません |
| `scripts/build.mjs` | 組み立て。`node scripts/build.mjs --game <ゲーム> --out site`（`--strict` `--commit` `--date` も使える） |
| `scripts/lib/finder.mjs` | 探し方（文字コードの判定・ファイル探し・行探し） |
| `scripts/lib/page.mjs` | ページへの埋めこみ（`</script>` で切れないようにする）・日付の文・要確認の一覧 |
| `tests/finder.test.mjs`, `tests/page.test.mjs` | テスト 23 個（`node --test`） |
| `.github/workflows/update.yml` | 毎日 6:00（cron `0 21 * * *`）と手動。権限は `contents: read`・`pages: write`・`id-token: write` だけ |
| `README.md` | 置き場の作り方・classic トークン（`repo`）・Secret `GAME_REPO_TOKEN`・Pages の Source を「GitHub Actions」に・手で動かす方法 |
| `package.json` | 依存なし。`npm test` と `npm run build` だけ |
| `.gitignore` | `game/` `site/` `node_modules/` |

外のライブラリは使っていません。Shift-JIS は Node 24 の `TextDecoder('shift_jis')` で読めることを確かめました（Node v24.21.0、`日本語` のバイトを正しく読めた）。

## 3. ページの型（template）で変えた所

Artifact との差は次の 4 つだけです（ほかは一字も変えていません）。

1. `const ROLES=[…]` と `const C=[…]` を外し、`<script type="application/json" id="guide-data">__GUIDE_DATA__</script>` を読んで同じ形の配列に組み直す形にした。表示の部分（`show()` など）はそのまま。
2. 「行番号はコミット a0e0388（…）時点のコードのものです。」を「行番号は毎朝ゲームのコードを読み直して直しています（コード: <短い id>（<日付>）時点）。」にした。**この文の言い回しは仮**（設計書は「コード: <id>（<日付>）時点を出す」とだけ書いてある）。
3. 「要確認」のカードには、場所の行の後ろに小さな札「要確認」を付ける（色は和（墨）の `--ind` / `--indbg`）。札が1枚でもあるときだけ、上の帯に「『要確認』の札が付いたカードは…前の値のまま出しています。」の1行を出す。**札の見た目と文は仮**。
4. 上の札の CSS 1行（`.check`）。

確かめ方：ブラウザは開かず、Node で組み立てた `site/index.html` の script を、簡単な作り物の DOM で動かしました。通信のタブで 9 枚のカード・黄色 9 か所が出る、要確認の札が付く・付かない、説明の1行が出る・出ないを確かめました。見た目（色・崩れ）は目では確かめていません（**未確認**）。

## 4. テスト（先に書いて、失敗を確かめてから作った）

### 1回目（設計書のとおりの探し方）

- テストを先に書き、`scripts/lib/*.mjs` を「未実装」で投げるだけの形にして流した → **17 個すべて失敗（RED）**。
  - decodeSource（UTF-8・Shift-JIS・BOM）／parseLineHint（数・範囲・関数名）／findFile（名前・道つき・大文字小文字・.git を見ない・無い）／同じ行／空白の違い（前後の空白・タブ・中の空白の数）／Shift-JIS のファイル／BOM の1行目／範囲「66〜69」／数でない行の書き方「Camera_Update()」／同じ行が2つ（前の行に近い方）／行が無い／ファイルが無い／renderPage の埋めこみと `</script>` 対策・エスケープ・印が無いとき止める／日付の文／要確認の一覧
- テストを `test:` でコミットしてから作った → **17 個すべて成功（GREEN）**。

### 2回目（後ろのコメント）

本物のゲームで組み立てると、設計書のとおり（前後の空白を除いて同じ）では 8 枚が見つかりませんでした（5 章）。8 枚とも、ゲームのコードの行の後ろにコメントがある（`const float ATTACK_DAMAGE = 50.0f;\t// 2 hits for a 100 HP wall` など）か、カードの行が `...` で省いてある物でした。

- テストを 6 個足して流した → **6 個失敗（RED）**（後ろのコメント・`//PlayAudio` のようなコメントの行・後ろがコメントでないときは見つけない・そのまま同じ行を先に選ぶ・`...` の前まで・`strict`）。
- 作った → **23 個すべて成功（GREEN）**。
- 2回目の 6 個は、失敗を確かめたあと、作った物と同じコミット（b9724e5）に入れました（テストだけのコミットは分けていません）。
- 途中で、ファイルの一覧を覚えておく仕組み（キャッシュ）のせいで、あとから足したテスト用のファイルが見えない失敗が1つありました。覚えておく仕組みはやめました（44 枚でも組み立ては 1 秒かかりません）。

```
ℹ tests 23
ℹ pass 23
ℹ fail 0
```

## 5. 本物のゲームで組み立てた結果

ゲーム: `game/`（commit **33f225d**、2026-12-11 11:47 JST「2重定義を直した」）。`game/` の中は何も変えていません（`git status` は空）。

- ページの時点の文: 「コード: 33f225d（2026年12月11日）時点」
- **ふつう（後ろのコメントを除いて比べる）: 44 枚中 44 枚見つかった・要確認 0 枚**
- `--strict`（設計書のとおり）: 36 枚見つかった・要確認 8 枚（下の表の「比べ方」が「コメント」「...」の 8 枚）

### カードの行の表（前の行 → 今の行）

ファイルはほぼ Shift-JIS で、UTF-8 は PlayerComponent.h・BreakableClass.cpp・inventory.h の 3 つでした。

| # | 担当 | カード | ファイル | 前の行 → 今の行 | 比べ方 | メモ |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | player | 歩く速さ | PlayerComponent.h | 12 → 12 | 同じ | |
| 2 | player | 攻撃が届く距離 | PlayerComponent.cpp | 42 → 42 | 同じ | |
| 3 | player | 攻撃力 | PlayerComponent.cpp | 43 → 43 | コメント | |
| 4 | player | 攻撃ボタン | PlayerComponent.cpp | 40 → 40 | 同じ | |
| 5 | player | 移動キー | PlayerComponent.cpp | 66〜69 → 66〜69 | 同じ | |
| 6 | player | 犬が出てくる位置 | Player.cpp | 74 → 74 | 同じ | |
| 7 | player | 犬の見た目 | Player.cpp | 86 → 86 | 同じ | |
| 8 | player | 重力 | RigidbodyClass.h | 42 → 42 | 同じ | |
| 9 | stage | 壁の多さ | Player.cpp | 231 → 231 | 同じ | |
| 10 | stage | 壁の固さ | Player.cpp | 223 → 223 | 同じ | |
| 11 | stage | 壁の厚さ | Player.cpp | 225 → 225 | 同じ | |
| 12 | stage | お宝の多さ | Player.cpp | 215 → 215 | 同じ | |
| 13 | stage | お宝の価値 | Player.cpp | 54 → 54 | 同じ | |
| 14 | stage | お宝の見た目 | Player.cpp | 35 → 35 | 同じ | 同じ行が 2 か所。前の行に近い 35 を選んだ |
| 15 | stage | 搬出口の位置 | Player.cpp | 175 → 175 | 同じ | |
| 16 | stage | 床の大きさ | Player.cpp | 132 → 132 | 同じ | |
| 17 | stage | 壁が崩れる速さ | BreakableClass.cpp | 13 → 13 | コメント | |
| 18 | time | 制限時間 | GameManager.cpp | 9 → 9 | 同じ | |
| 19 | time | タイマーが赤くなる時間 | GameManager.cpp | 93 → 93 | 同じ | |
| 20 | time | 壁を壊すと減る時間 | Player.cpp | 224 → 224 | 同じ | |
| 21 | time | 持てるお宝の数 | inventory.h | 6 → 6 | 同じ | |
| 22 | time | スコアの桁数 | ScoreManager.cpp | 8 → 8 | 同じ | |
| 23 | camera | 見下ろす角度 | camera.cpp | 25 → 25 | コメント | |
| 24 | camera | カメラの遠さ | camera.cpp | 26 → 26 | コメント | |
| 25 | camera | 視野の広さ | camera.cpp | 62 → 62 | 同じ | |
| 26 | camera | 追いかける速さ | camera.cpp | 14 → 14 | コメント | |
| 27 | camera | ズームの限界 | camera.cpp | 16 → 16 | 同じ | |
| 28 | camera | カメラを固定にする | camera.cpp | Camera_Update() → Camera_Update() | 同じ | 行は 79 行目にあった（書き方は関数名のまま） |
| 29 | ui | タイマーの位置 | GameManager.cpp | 13 → 13 | 同じ | |
| 30 | ui | プレイヤーアイコン | UI.cpp | 88 → 88 | 同じ | |
| 31 | ui | エモートの表示時間 | UI.cpp | 24 → 24 | 同じ | |
| 32 | ui | フェードの長さ | Title.cpp | 99 → 99 | 同じ | |
| 33 | ui | 画面の明るさ | Game.cpp | **55 → 62** | コメント | ずれを直した |
| 34 | ui | BGM を流す | Game.cpp | **73 → 80** | コメント | ずれを直した |
| 35 | ui | タイトルの画像 | Title.cpp | 29 → 29 | ... | コードの行はカードのまま（`...` 付き） |
| 36 | net | ソロ／オンライン | GameConfig.h | 18 → 18 | 同じ | |
| 37 | net | つなぐ先 | GameConfig.h | 22 → 22 | 同じ | |
| 38 | net | サーバーPCのIP | GameConfig.h | 44 → 44 | 同じ | |
| 39 | net | テストの人数 | GameConfig.h | 58 → 58 | 同じ | |
| 40 | net | 参加人数 | NetworkConfig.h | 8 → 8 | 同じ | |
| 41 | net | カウントダウン | NetworkServer.h | 113 → 113 | 同じ | |
| 42 | net | ポート番号 | NetworkConfig.h | 17 → 17 | 同じ | |
| 43 | net | ロビーからゲームへ移る | Lobby.cpp | 1095 → 1095 | 同じ | |
| 44 | net | ゲームが動き出す合図 | Game.cpp | **129 → 136** | 同じ | ずれを直した |

ずれていたのは Game.cpp の 3 枚だけで、どれも 7 行ずれていました（Artifact の元のコミット a0e0388 のあと、33f225d で Game.cpp の上の方に 7 行増えたと思われます）。

### 要確認（見つからなかったカード）

- **ふつうの探し方では 0 枚。**
- 設計書のとおり（`--strict`）だと次の 8 枚が要確認になります。わけと、ゲームの今の行：

| カード | ファイル | 前の行 | 探した行（カード） | ゲームの今の行 |
| --- | --- | --- | --- | --- |
| 攻撃力 | PlayerComponent.cpp | 43 | `const float ATTACK_DAMAGE = 50.0f;` | 43: `const float ATTACK_DAMAGE = 50.0f;	// 2 hits for a 100 HP wall` |
| 壁が崩れる速さ | BreakableClass.cpp | 13 | `#define BREAK_TIME   (0.25f)` | 13: `#define BREAK_TIME   (0.25f)   // seconds of shrink animation` |
| 見下ろす角度 | camera.cpp | 25 | `static float g_Pitch = 1.2f;` | 25: `static float g_Pitch = 1.2f;	…	//見下ろし角` |
| カメラの遠さ | camera.cpp | 26 | `static float g_Distance = 5.75f;` | 26: `static float g_Distance = 5.75f;	…	//対象からの距離` |
| 追いかける速さ | camera.cpp | 14 | `#define CAMERA_FOLLOW_RATE (0.15f)` | 14: `#define CAMERA_FOLLOW_RATE	(0.15f)		//追従の滑らかさ` |
| 画面の明るさ | Game.cpp | 55 | `d = XMFLOAT4(0.2f, 0.2f, 0.2f, 1.0f);` | 62: `d = XMFLOAT4(0.2f, 0.2f, 0.2f, 1.0f);//ライトアンビエント色設定` |
| BGM を流す | Game.cpp | 73 | `//PlayAudio(g_BgmID, true);` | 80: `//PlayAudio(g_BgmID, true);	//再生開始（ループあり）` |
| タイトルの画像 | Title.cpp | 29 | `LoadFromWICFile(L"asset\\texture\\title00.png", ...` | 29: `LoadFromWICFile(L"asset\\texture\\title00.png", WIC_FLAGS_NONE, &metadata, image);` |

カードの文（`data/cards.json`）は直していません。

## 6. 迷った所・決めた所（判断してほしい所）

1. **探し方を設計書より少しゆるくした（いちばん大事）。** 設計書は「`find` と同じ行（前後の空白を除いて同じ）」です。そのままだと、初日から 8 枚が要確認になり、そのうち 2 枚（画面の明るさ・BGM）は行番号が古いまま出続けます。そこで、強い順に「同じ → 後ろのコメントを除いて同じ → `...` の前まで同じ」で探す形にしました。`--strict` を付ければ設計書のとおりに戻せます。workflow はふつう（ゆるい方）で動かしています。どちらにするか決めてください。
   - 後ろのコメントで合った行は、ページにはコメントを除いた形で出します（今のガイドと同じ見え方）。
   - 「同じ」は、中の空白・タブの数の違いも問わない形にしました（移動キーのカードは中に空白が4つあるため）。
2. 同じ行が何か所もあるときは、前の行番号に近い方を選びます（お宝の見た目で起きた）。
3. ファイル名は大文字・小文字を問わず、いくつも当たれば浅い所の物を選びます（今のゲームでは重なりなし）。
4. **カードの説明の中の行番号は直りません。** 例：「画面の明るさ」の説明「51行目が光の強さ、44行目が光の向き」は、今のコードではずれている可能性が高いです（Game.cpp が 7 行増えたため。確かめていません）。ほかにも「壁の厚さ」236・253行目、「床の大きさ」134行目、「壁が崩れる速さ」14・15行目、「ズームの限界」15〜18行目、「タイマーの位置」10・11行目、「プレイヤーアイコン」15行目、「エモートの表示時間」25行目、「フェードの長さ」Title.cpp:35 など、「タイトルの画像」Result.cpp 56行目、「参加人数」11行目、「ロビーからゲームへ移る」204行目が説明の中にあります。README にも注意を書きました。
5. 「カメラを固定にする」は 79 行目の `if (Keyboard_IsKeyDown(KK_A))` に合いました。それが `Camera_Update()` の中かどうかは確かめていません（行の書き方は関数名のまま出すので、ページの見え方は変わりません）。
6. 「タイトルの画像」は `...` 付きのまま出します（今のガイドの書き方）。
7. ページの時点の文と「要確認」の札・説明の文は仮です（3 章）。
8. ゲームの置き場の `ref: main` と `persist-credentials: false`（トークンを `.git` に残さない）を workflow に足しました。トークンはログ・ページ・文書に出していません（workflow の中は `${{ secrets.GAME_REPO_TOKEN }}` だけ）。
9. workflow の YAML は、手で読んで確かめただけです（この PC に YAML を読む道具が無く、GitHub でも動かしていない）。**動くかは未確認**。初めて動かすのは README の手順 5（Run workflow）です。
10. git の改行の設定（autocrlf）がこの PC の全体の設定で有効なので、コミットのときに「LF が CRLF に」の警告が出ました。全体の設定は変えていません。

## 7. コミット（`feature/auto-update`）

```
（このあと）docs: 作業の報告
a41cf64 docs: 置き場・トークン・Secret・Pages の設定のしかた
516711a feat: 毎日 6:00 にゲームを読み直して Pages に出す workflow
26ff636 feat: 今のガイドの型とカードのデータ（cards.json を埋めこんで読む）
b9724e5 feat: カードの行をゲームのコードから探して直す組み立て
75397fb test: 行の探し方とページの組み立てのテスト（先に書いて失敗を確かめた）
4032407 docs: 設計書と置き場のはじめの設定
```

## 8. ユーザーがすること（まだしていない）

README の「はじめの設定」のとおり：公開の置き場を作る → classic トークン（`repo`）を作る → Secret `GAME_REPO_TOKEN` に入れる → Pages の Source を「GitHub Actions」に → Run workflow。
