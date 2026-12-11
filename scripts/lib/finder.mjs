// カードの「コードの行」を、ゲームのフォルダの中から探す。
// 外のライブラリは使わない（Node の TextDecoder で Shift-JIS も読む）。
import fs from 'node:fs';
import path from 'node:path';

// 探さないフォルダ（大きい・コードが無い）
const SKIP_DIRS = new Set(['.git', '.vs', 'node_modules', 'x64', 'Debug', 'Release', 'ipch']);

// ファイルの中身を文字にする。UTF-8 で読めなければ Shift-JIS（CP932）で読む。
export function decodeSource(buf) {
  let text;
  let encoding;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    encoding = 'utf-8';
  } catch {
    text = new TextDecoder('shift_jis').decode(buf);
    encoding = 'shift_jis';
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return { text, encoding };
}

// 改行は CR LF / LF / CR だけで分ける（U+0085 などでは分けない）
export function splitLines(text) {
  return text.split(/\r\n|\r|\n/);
}

// 比べるときの形: 前後の空白を除き、中の空白の続きを1つにまとめる
export function normalizeLine(s) {
  return String(s).trim().replace(/\s+/g, ' ');
}

// 行の書き方: "12" / "66〜69" / "Camera_Update()" など
export function parseLineHint(hint) {
  const h = String(hint ?? '').trim();
  let m = h.match(/^(\d+)$/);
  if (m) return { kind: 'line', start: Number(m[1]) };
  m = h.match(/^(\d+)\s*([〜~～\-–])\s*(\d+)$/);
  if (m) return { kind: 'range', start: Number(m[1]), end: Number(m[3]), sep: m[2] };
  return { kind: 'name', text: h };
}

// フォルダの中のファイルを全部（相対の道、区切りは /）
function listFiles(root) {
  const key = path.resolve(root);
  const out = [];
  const walk = (dir, rel) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), r);
      } else if (e.isFile()) {
        out.push(r);
      }
    }
  };
  walk(key, '');
  return out;
}

// 名前（"Player.cpp"）か道（"GameServer/GameServer.cpp"）でファイルを探す。
// 大文字・小文字は問わない。いくつも当たれば、浅い所の物を選ぶ。
export function findFile(root, file) {
  const want = String(file).replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  const hits = listFiles(root).filter((rel) => {
    const l = rel.toLowerCase();
    return l === want || l.endsWith('/' + want);
  });
  if (hits.length === 0) return null;
  hits.sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length || a.localeCompare(b));
  const rel = hits[0];
  return { rel, path: path.join(root, ...rel.split('/')), candidates: hits };
}

function readSource(p) {
  const { text, encoding } = decodeSource(fs.readFileSync(p));
  return { lines: splitLines(text), encoding };
}

const ELLIPSIS = /\s*(\.\.\.|…)$/;

// 1行を比べる。合えば、ページに出すコードの行を返す（合わなければ null）。
//   exact   … 前後の空白を除いて同じ（中の空白の数の違いは問わない）
//   comment … 行の後ろのコメント（// や /*）を除くと同じ
//   prefix  … カードの行が「...」で終わるとき、その前までが行の始まりと同じ
function matchLine(raw, card, kind) {
  const t = raw.trim();
  const want = normalizeLine(card.find);
  if (want === '') return null;
  if (kind === 'exact') return normalizeLine(t) === want ? t : null;
  if (kind === 'comment') {
    const re = /\/\/|\/\*/g;
    let m;
    while ((m = re.exec(t)) !== null) {
      const before = t.slice(0, m.index);
      if (before.trim() !== '' && normalizeLine(before) === want) return before.trimEnd();
    }
    return null;
  }
  if (kind === 'prefix') {
    if (!ELLIPSIS.test(card.find)) return null;
    const head = normalizeLine(String(card.find).replace(ELLIPSIS, ''));
    if (head.length < 4) return null;
    return normalizeLine(t).startsWith(head) ? String(card.find).trim() : null;
  }
  return null;
}

// カード1枚の行を探す。
// 返す物: status（ok / missing-line / missing-file）、line（ページに出す行の書き方）、
// code（ページに出すコードの行）、foundLine（見つかった行。無ければ null）など。
// strict: true なら exact だけで探す（設計書のとおりの探し方）
export function locateCard(card, { root, strict = false }) {
  const hint = parseLineHint(card.lineHint);
  const base = {
    file: card.file,
    oldLine: String(card.lineHint ?? ''),
    find: card.find,
    line: String(card.lineHint ?? ''),
    code: card.find,
    foundLine: null,
    matches: 0,
    rel: null,
    encoding: null,
  };

  const f = findFile(root, card.file);
  if (!f) return { ...base, status: 'missing-file' };
  const { lines, encoding } = readSource(f.path);
  const res = { ...base, rel: f.rel, encoding, otherFiles: f.candidates.slice(1) };

  // 合い方の強い順に探し、見つかった所で止める
  const kinds = strict ? ['exact'] : ['exact', 'comment', 'prefix'];
  let hits = [];
  let matchKind = null;
  for (const kind of kinds) {
    hits = [];
    lines.forEach((l, i) => {
      const code = matchLine(l, card, kind);
      if (code !== null) hits.push({ n: i + 1, code });
    });
    if (hits.length) {
      matchKind = kind;
      break;
    }
  }
  if (hits.length === 0) return { ...res, status: 'missing-line' };

  // いくつも当たれば、前の行番号に近い物（前の行番号が無ければ最初の物）
  let best = hits[0];
  if (hint.kind !== 'name') {
    best = hits.reduce((a, b) => (Math.abs(b.n - hint.start) < Math.abs(a.n - hint.start) ? b : a));
  }
  const pick = best.n;

  let line;
  if (hint.kind === 'line') line = String(pick);
  else if (hint.kind === 'range') line = `${pick}${hint.sep}${pick + (hint.end - hint.start)}`;
  else line = hint.text;

  return {
    ...res,
    status: 'ok',
    line,
    code: best.code,
    foundLine: pick,
    matches: hits.length,
    matchKind,
  };
}
