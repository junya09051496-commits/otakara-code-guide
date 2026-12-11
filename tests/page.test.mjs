// ページの組み立て（scripts/lib/page.mjs）のテスト。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPage, missingReport, formatDateJa } from '../scripts/lib/page.mjs';

const TEMPLATE = '<p id="asof">__CODE_AS_OF__</p><script type="application/json" id="guide-data">__GUIDE_DATA__</script>';

test('renderPage: JSON を埋め、</script> で切れないようにする', () => {
  const html = renderPage(TEMPLATE, {
    data: { cards: [{ code: 'a </script><b>' }] },
    asOf: 'コード: abc1234（2026年12月11日）時点',
  });
  assert.ok(!html.includes('__GUIDE_DATA__'));
  assert.ok(!html.includes('__CODE_AS_OF__'));
  assert.equal(html.split('</script>').length, 2); // 終わりの1つだけ
  const json = html.match(/id="guide-data">([\s\S]*)<\/script>/)[1];
  assert.equal(JSON.parse(json).cards[0].code, 'a </script><b>');
  assert.ok(html.includes('コード: abc1234（2026年12月11日）時点'));
});

test('renderPage: 時点の文の < > はエスケープする', () => {
  const html = renderPage(TEMPLATE, { data: {}, asOf: '<x>' });
  assert.ok(html.includes('&lt;x&gt;'));
});

test('renderPage: 型に印が無ければ止める', () => {
  assert.throws(() => renderPage('<p></p>', { data: {}, asOf: '' }), /__GUIDE_DATA__/);
});

test('formatDateJa: 2026-12-01 → 2026年12月1日', () => {
  assert.equal(formatDateJa('2026-12-01'), '2026年12月1日');
});

test('missingReport: 要確認の一覧（無ければ空の知らせ）', () => {
  assert.match(missingReport([]), /要確認はありません/);
  const md = missingReport([
    { title: '攻撃力', file: 'PlayerComponent.cpp', oldLine: '43', status: 'missing-line', find: 'const float X = 1;' },
    { title: '無い', file: 'Nothing.cpp', oldLine: '1', status: 'missing-file', find: 'x' },
  ]);
  assert.match(md, /要確認 2 件/);
  assert.match(md, /攻撃力/);
  assert.match(md, /行が見つからない/);
  assert.match(md, /ファイルが見つからない/);
});
