// ページ（site/index.html）の組み立てと、要確認の一覧の文。

const DATA_MARK = '__GUIDE_DATA__';
const ASOF_MARK = '__CODE_AS_OF__';

const escHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// <script type="application/json"> の中に入れても切れない JSON
export function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function renderPage(template, { data, asOf }) {
  if (!template.includes(DATA_MARK)) throw new Error(`型に ${DATA_MARK} がありません`);
  if (!template.includes(ASOF_MARK)) throw new Error(`型に ${ASOF_MARK} がありません`);
  return template
    .split(DATA_MARK).join(safeJson(data))
    .split(ASOF_MARK).join(escHtml(asOf));
}

// "2026-12-01" → "2026年12月1日"
export function formatDateJa(ymd) {
  const m = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(ymd);
  return `${Number(m[1])}年${Number(m[2])}月${Number(m[3])}日`;
}

const REASON = {
  'missing-line': '行が見つからない',
  'missing-file': 'ファイルが見つからない',
};

// 要確認のカードの一覧（Markdown。標準出力と $GITHUB_STEP_SUMMARY に出す）
export function missingReport(missing) {
  if (missing.length === 0) return '要確認はありません。すべてのカードの行が見つかりました。\n';
  const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const rows = missing.map(
    (m) => `| ${cell(m.title)} | ${cell(m.file)} | ${cell(m.oldLine)} | ${REASON[m.status] ?? m.status} | \`${cell(m.find)}\` |`,
  );
  return [
    `### 要確認 ${missing.length} 件`,
    '',
    'ゲームのコードの中に、カードのコードの行と同じ行が見つかりませんでした。ページには前の値のまま「要確認」の印を付けて出しています。`data/cards.json` の `find` を今のコードに合わせて直してください。',
    '',
    '| カード | ファイル | 前の行 | わけ | 探した行 |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}
