#!/usr/bin/env node
// コードガイドのページを組み立てる。
//   node scripts/build.mjs --game <ゲームのフォルダ> --out site
// カードごとに、ゲームのコードの中から同じ行を探して、行番号とコードの行を今の物に直す。
// 見つからないカードは「要確認」にして前の値のまま出す（失敗にはしない）。
// 行の後ろのコメントは除いて比べる。--strict を付けると「前後の空白を除いて同じ」だけで探す。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { locateCard } from './lib/finder.mjs';
import { renderPage, missingReport, formatDateJa } from './lib/page.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');

const { values: args } = parseArgs({
  options: {
    game: { type: 'string' },
    out: { type: 'string', default: 'site' },
    data: { type: 'string', default: path.join(repoRoot, 'data', 'cards.json') },
    template: { type: 'string', default: path.join(repoRoot, 'template', 'index.html') },
    commit: { type: 'string' },
    date: { type: 'string' },
    strict: { type: 'boolean', default: false },
  },
});

if (!args.game) {
  console.error('使い方: node scripts/build.mjs --game <ゲームのフォルダ> --out site');
  process.exit(2);
}
const gameDir = path.resolve(args.game);
if (!fs.statSync(gameDir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`ゲームのフォルダがありません: ${gameDir}`);
  process.exit(2);
}

// ゲームのコードの時点（コミットの短い id と日本時間の日付）
function codeVersion() {
  if (args.commit) return { short: args.commit, date: args.date ?? '' };
  try {
    const out = execFileSync(
      'git',
      ['-c', `safe.directory=${gameDir.replace(/\\/g, '/')}`, '-C', gameDir, 'log', '-1', '--format=%h%n%ct'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim().split('\n');
    const when = new Date(Number(out[1]) * 1000);
    const ymd = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(when); // YYYY-MM-DD
    return { short: out[0], date: args.date ?? ymd };
  } catch {
    return { short: '不明', date: args.date ?? '' };
  }
}

const data = JSON.parse(fs.readFileSync(args.data, 'utf8'));
const template = fs.readFileSync(args.template, 'utf8');
const ver = codeVersion();

const results = data.cards.map((card) => ({ card, r: locateCard(card, { root: gameDir, strict: args.strict }) }));

const pageData = {
  code: { commit: ver.short, date: ver.date },
  roles: data.roles,
  cards: results.map(({ card, r }) => ({
    role: card.role,
    title: card.title,
    file: card.file,
    line: r.line,
    code: r.code,
    hl: card.hl,
    what: card.what,
    ex: card.ex,
    check: r.status !== 'ok',
  })),
};

const dateText = ver.date ? `（${formatDateJa(ver.date)}）` : '';
const asOf = `コード: ${ver.short}${dateText}時点`;
const html = renderPage(template, { data: pageData, asOf });

const outDir = path.resolve(args.out);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), html);

// ---- 結果を出す ----
const missing = results.filter(({ r }) => r.status !== 'ok').map(({ card, r }) => ({ ...r, title: card.title }));
const ok = results.length - missing.length;

console.log(`${asOf}${args.strict ? '（strict）' : ''}`);
console.log(`カード ${results.length} 枚: 見つかった ${ok} 枚 / 要確認 ${missing.length} 枚`);
console.log('');
console.log('カード\tファイル\t前の行 → 今の行\tメモ');
for (const { card, r } of results) {
  const notes = [];
  if (r.status === 'missing-file') notes.push('要確認（ファイルが無い）');
  if (r.status === 'missing-line') notes.push('要確認（行が無い）');
  if (r.status === 'ok' && r.foundLine !== null && r.line !== r.oldLine) notes.push('ずれを直した');
  if (r.status === 'ok' && r.line === r.oldLine && /^\D/.test(r.line)) notes.push(`${r.foundLine} 行目にあった`);
  if (r.matchKind === 'comment') notes.push('後ろのコメントを除いて一致');
  if (r.matchKind === 'prefix') notes.push('「...」の前までで一致');
  if (card.hl && !r.code.includes(card.hl)) notes.push(`黄色の「${card.hl}」がコードの行に無い`);
  if (r.matches > 1) notes.push(`同じ行が ${r.matches} か所（前の行に近い方）`);
  if (r.otherFiles?.length) notes.push(`同じ名前のファイルがほかにも: ${r.otherFiles.join(', ')}`);
  if (r.encoding === 'shift_jis') notes.push('Shift-JIS');
  console.log(`${card.title}\t${r.rel ?? card.file}\t${r.oldLine} → ${r.line}\t${notes.join(' / ')}`);
}
console.log('');
const report = missingReport(missing);
console.log(report);

if (process.env.GITHUB_STEP_SUMMARY) {
  const head = `## コードガイドの組み立て\n\n${asOf}。カード ${results.length} 枚のうち、見つかった ${ok} 枚・要確認 ${missing.length} 枚。\n\n`;
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, head + report + '\n');
}
console.log(`書き出し: ${path.join(outDir, 'index.html')}`);
