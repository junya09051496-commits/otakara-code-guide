// 探し方（scripts/lib/finder.mjs）のテスト。node --test で動かす。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  decodeSource,
  parseLineHint,
  findFile,
  locateCard,
} from '../scripts/lib/finder.mjs';

let root;

// Shift-JIS で「速さ」= 91 AC 82 B3
const SJIS_HAYASA = [0x91, 0xac, 0x82, 0xb3];

before(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'otakara-finder-'));
  const w = (rel, content) => {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  };
  // ふつうの UTF-8（CRLF）
  w('Player.cpp', [
    '#include "Player.h"',
    '',
    'float speed = 5.0f;',
    '',
    'int r_value = 8;',
  ].join('\r\n'));
  // 前後の空白と、中の空白の数が違う
  w('Space.cpp', [
    '// 1',
    '// 2',
    '\t\tif (Keyboard_IsKeyDown(KK_UP))\tinput.z += 1.0f;   ',
  ].join('\r\n'));
  // Shift-JIS（UTF-8 として読めない）
  w('Sjis.cpp', Buffer.concat([
    Buffer.from('// top\r\nint a = 1;\r\nfloat s = 2.0f; // ', 'latin1'),
    Buffer.from(SJIS_HAYASA),
    Buffer.from('\r\n', 'latin1'),
  ]));
  // BOM 付き UTF-8
  w('Bom.cpp', '﻿#define SCORE_MAX (5)\n');
  // 範囲（66〜69 の代わりに、始まりが 10 行目）
  w('Range.cpp', [
    ...Array.from({ length: 9 }, (_, i) => `// line ${i + 1}`),
    'if (Keyboard_IsKeyDown(KK_UP))    input.z += 1.0f;',
    'if (Keyboard_IsKeyDown(KK_DOWN))  input.z -= 1.0f;',
    'if (Keyboard_IsKeyDown(KK_LEFT))  input.x -= 1.0f;',
    'if (Keyboard_IsKeyDown(KK_RIGHT)) input.x += 1.0f;',
  ].join('\n'));
  // 関数名で書いた行（Camera_Update()）
  w('camera.cpp', [
    'void Camera_Update()',
    '{',
    '    float dt = 0.016f;',
    '',
    '    if (Keyboard_IsKeyDown(KK_A))',
    '        g_Yaw -= dt;',
    '}',
  ].join('\n'));
  // 同じ行が2つ。前の行番号に近い方を選ぶ
  w('Title.cpp', [
    'SetFade(',
    '40,',
    'color);',
    ...Array.from({ length: 20 }, () => '//'),
    'SetFade(',
    '40,',
    'color);',
  ].join('\n'));
  // 道つきの名前（GameServer/GameServer.cpp）
  w('GameServer/GameServer.cpp', 'int main() {}\n');
  w('Other/GameServer.cpp', 'int other() {}\n');
  // .git の中は探さない
  w('.git/Hidden.cpp', 'float speed = 5.0f;\n');
});

after(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

const card = (o) => ({
  role: 'player', title: 't', hl: '', what: '', ex: '', ...o,
});

test('decodeSource: UTF-8 と Shift-JIS と BOM を読み分ける', () => {
  const u = decodeSource(Buffer.from('const a = "あ";', 'utf8'));
  assert.equal(u.encoding, 'utf-8');
  assert.equal(u.text, 'const a = "あ";');

  const s = decodeSource(Buffer.from([0x2f, 0x2f, 0x20, ...SJIS_HAYASA]));
  assert.equal(s.encoding, 'shift_jis');
  assert.equal(s.text, '// 速さ');

  const b = decodeSource(Buffer.from('﻿abc', 'utf8'));
  assert.equal(b.text, 'abc');
});

test('parseLineHint: 数・範囲・関数名', () => {
  assert.deepEqual(parseLineHint('12'), { kind: 'line', start: 12 });
  assert.deepEqual(parseLineHint('66〜69'), { kind: 'range', start: 66, end: 69, sep: '〜' });
  assert.deepEqual(parseLineHint('15~18'), { kind: 'range', start: 15, end: 18, sep: '~' });
  assert.deepEqual(parseLineHint('Camera_Update()'), { kind: 'name', text: 'Camera_Update()' });
});

test('findFile: 名前でも道つきでも探す。.git の中は見ない', () => {
  assert.equal(findFile(root, 'Player.cpp').rel, 'Player.cpp');
  assert.equal(findFile(root, 'GameServer/GameServer.cpp').rel, 'GameServer/GameServer.cpp');
  assert.equal(findFile(root, 'player.cpp').rel, 'Player.cpp'); // 大文字小文字は問わない
  assert.equal(findFile(root, 'Hidden.cpp'), null);
  assert.equal(findFile(root, 'Nothing.cpp'), null);
});

test('同じ行: 行番号と今の行を入れる', () => {
  const r = locateCard(card({ file: 'Player.cpp', find: 'float speed = 5.0f;', lineHint: '12' }), { root });
  assert.equal(r.status, 'ok');
  assert.equal(r.foundLine, 3);
  assert.equal(r.line, '3');
  assert.equal(r.code, 'float speed = 5.0f;');
  assert.equal(r.oldLine, '12');
});

test('空白の違い: 前後の空白・タブ・中の空白の数が違っても見つける', () => {
  const r = locateCard(card({
    file: 'Space.cpp', find: 'if (Keyboard_IsKeyDown(KK_UP))    input.z += 1.0f;', lineHint: '1',
  }), { root });
  assert.equal(r.status, 'ok');
  assert.equal(r.foundLine, 3);
  // ページに出すのは今のファイルの行（前後の空白だけ除く）
  assert.equal(r.code, 'if (Keyboard_IsKeyDown(KK_UP))\tinput.z += 1.0f;');
});

test('Shift-JIS のファイル: 日本語の入った行も見つける', () => {
  const r = locateCard(card({ file: 'Sjis.cpp', find: 'float s = 2.0f; // 速さ', lineHint: '9' }), { root });
  assert.equal(r.status, 'ok');
  assert.equal(r.foundLine, 3);
  assert.equal(r.encoding, 'shift_jis');
  assert.equal(r.code, 'float s = 2.0f; // 速さ');
});

test('BOM 付きのファイルの1行目も見つける', () => {
  const r = locateCard(card({ file: 'Bom.cpp', find: '#define SCORE_MAX (5)', lineHint: '8' }), { root });
  assert.equal(r.status, 'ok');
  assert.equal(r.foundLine, 1);
});

test('範囲 66〜69: 始まりの行を探し、幅はそのまま', () => {
  const r = locateCard(card({
    file: 'Range.cpp', find: 'if (Keyboard_IsKeyDown(KK_UP))    input.z += 1.0f;', lineHint: '66〜69',
  }), { root });
  assert.equal(r.status, 'ok');
  assert.equal(r.foundLine, 10);
  assert.equal(r.line, '10〜13');
});

test('数でない行の書き方（Camera_Update()）: 書き方はそのまま、行の中身は今の物', () => {
  const r = locateCard(card({ file: 'camera.cpp', find: 'if (Keyboard_IsKeyDown(KK_A))', lineHint: 'Camera_Update()' }), { root });
  assert.equal(r.status, 'ok');
  assert.equal(r.line, 'Camera_Update()');
  assert.equal(r.foundLine, 5);
  assert.equal(r.code, 'if (Keyboard_IsKeyDown(KK_A))');
});

test('同じ行が2つ以上: 前の行番号に近い方を選び、数を残す', () => {
  const near = locateCard(card({ file: 'Title.cpp', find: '40,', lineHint: '25' }), { root });
  assert.equal(near.foundLine, 25);
  assert.equal(near.matches, 2);
  const far = locateCard(card({ file: 'Title.cpp', find: '40,', lineHint: '1' }), { root });
  assert.equal(far.foundLine, 2);
});

test('行が見つからない: 要確認にして、今のガイドの値をそのまま出す', () => {
  const r = locateCard(card({ file: 'Player.cpp', find: 'float speed = 9.0f;', lineHint: '12' }), { root });
  assert.equal(r.status, 'missing-line');
  assert.equal(r.line, '12');
  assert.equal(r.code, 'float speed = 9.0f;');
  assert.equal(r.foundLine, null);
  assert.equal(r.rel, 'Player.cpp');
});

test('ファイルが無い: 要確認にして、今のガイドの値をそのまま出す', () => {
  const r = locateCard(card({ file: 'Nothing.cpp', find: 'int x = 1;', lineHint: '66〜69' }), { root });
  assert.equal(r.status, 'missing-file');
  assert.equal(r.line, '66〜69');
  assert.equal(r.code, 'int x = 1;');
  assert.equal(r.foundLine, null);
});

// ---- ゲームのコードには行の後ろにコメントがある。カードの行はコメントを省いて書いてある ----
const writeFixture = (rel, content) => {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
};

test('後ろのコメント: コメントを除くと同じ行なら見つける（コードの行はコメントを除いた形）', () => {
  writeFixture('Comment.cpp', [
    '// head',
    '\t\tconst float ATTACK_DAMAGE = 50.0f;\t// 2 hits',
    '#define CAMERA_FOLLOW_RATE\t(0.15f)\t\t/* 追従 */',
  ].join('\r\n'));
  const r = locateCard(card({ file: 'Comment.cpp', find: 'const float ATTACK_DAMAGE = 50.0f;', lineHint: '43' }), { root });
  assert.equal(r.status, 'ok');
  assert.equal(r.foundLine, 2);
  assert.equal(r.matchKind, 'comment');
  assert.equal(r.code, 'const float ATTACK_DAMAGE = 50.0f;');

  const r2 = locateCard(card({ file: 'Comment.cpp', find: '#define CAMERA_FOLLOW_RATE (0.15f)', lineHint: '14' }), { root });
  assert.equal(r2.status, 'ok');
  assert.equal(r2.foundLine, 3);
  assert.equal(r2.code, '#define CAMERA_FOLLOW_RATE\t(0.15f)');
});

test('後ろのコメント: コメントで始まる行（//PlayAudio）も、後ろのコメントを除いて見つける', () => {
  writeFixture('Bgm.cpp', [
    '\t//PlayAudio(g_BgmID);\t\t\t//ループなし',
    '\t//PlayAudio(g_BgmID, true);\t//ループあり',
  ].join('\n'));
  const r = locateCard(card({ file: 'Bgm.cpp', find: '//PlayAudio(g_BgmID, true);', lineHint: '73' }), { root });
  assert.equal(r.status, 'ok');
  assert.equal(r.foundLine, 2);
  assert.equal(r.code, '//PlayAudio(g_BgmID, true);');
});

test('後ろがコメントでなければ見つけない', () => {
  writeFixture('Two.cpp', 'int a = 1; int b = 2;\n');
  const r = locateCard(card({ file: 'Two.cpp', find: 'int a = 1;', lineHint: '1' }), { root });
  assert.equal(r.status, 'missing-line');
});

test('そのまま同じ行があれば、コメント付きの行より先に選ぶ', () => {
  writeFixture('Both.cpp', ['int a = 1; // x', 'int a = 1;'].join('\n'));
  const r = locateCard(card({ file: 'Both.cpp', find: 'int a = 1;', lineHint: '1' }), { root });
  assert.equal(r.foundLine, 2);
  assert.equal(r.matchKind, 'exact');
});

test('「...」で終わる行: その前までが同じ行の始まりなら見つけ、コードの行はカードのまま', () => {
  writeFixture('Wic.cpp', ['// a', '\tLoadFromWICFile(L"asset\\\\texture\\\\title00.png", WIC_FLAGS_NONE, &metadata, image);'].join('\n'));
  const find = 'LoadFromWICFile(L"asset\\\\texture\\\\title00.png", ...';
  const r = locateCard(card({ file: 'Wic.cpp', find, lineHint: '29' }), { root });
  assert.equal(r.status, 'ok');
  assert.equal(r.foundLine, 2);
  assert.equal(r.matchKind, 'prefix');
  assert.equal(r.code, find);
});

test('strict: 設計どおり「前後の空白を除いて同じ」だけで探す', () => {
  writeFixture('Strict.cpp', 'const float X = 1.0f; // c\n');
  const r = locateCard(card({ file: 'Strict.cpp', find: 'const float X = 1.0f;', lineHint: '1' }), { root, strict: true });
  assert.equal(r.status, 'missing-line');
});
