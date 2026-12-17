'use strict';

// 開始/終了の●の置き場所と、線どうしの重なりを検証する。
//
//   1. 出力の無い終了●は、全部の接続元より後ろで、どれかの接続元と中央が揃うこと
//   2. どの図形も、自分のフェーズの帯からはみ出さないこと
//   3. 起点も終点も違う線が、同じ軌道に重ならないこと
//
// どれも 2026-12-17 に見つかったもの。記述順や枝の長さで出たり出なかったりするので、
// 形の違う図を並べて、TB と LR の両方で見る。

const assert = require('assert');
const Swimlane = require('../swimlane.js');

let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    failed++;
    console.error(`NOT OK - ${name}`);
    console.error('  ' + (err && err.message ? err.message : err));
  }
}

const codeOf = (dir, body) => ['swimlane', `direction ${dir}`].concat(body).join('\n');

function layoutOf(code) {
  const parsed = Swimlane.parse(code);
  assert.strictEqual(parsed.errors.length, 0, '構文エラー: ' + JSON.stringify(parsed.errors));
  return { lay: Swimlane.computeLayout(parsed.state), state: parsed.state };
}

// 流れ方向の範囲と、交差方向の中央
const mainOf = (dir, b) => dir === 'TB' ? [b.y, b.y + b.h] : [b.x, b.x + b.w];
const centerOf = (dir, b) => dir === 'TB' ? b.x + b.w / 2 : b.y + b.h / 2;

// ---------------------------------------------------------------------------
// 1. 終了●の位置
// ---------------------------------------------------------------------------

const END_CASES = {
  '並列の枝が同じ段から合流': [
    'lane a "A"',
    'node d "判定" lane=a shape=decision', 'node x "X" lane=a', 'node y "Y" lane=a',
    'node e "完了" lane=a shape=enddot',
    'd -> x', 'd -> y', 'x -> e', 'y -> e',
  ],
  '枝の長さが違い、短い方が先に書かれている': [
    'lane a "A"',
    'node d "判定" lane=a shape=decision', 'node x "X" lane=a', 'node y "Y" lane=a', 'node z "Z" lane=a',
    'node e "完了" lane=a shape=enddot',
    'd -> x', 'd -> y', 'y -> z', 'x -> e', 'z -> e',
  ],
  '別レーンの短い枝が先に書かれている': [
    'lane a "A"', 'lane b "B"',
    'node d "判定" lane=a shape=decision', 'node x "X" lane=a', 'node y "Y" lane=b', 'node z "Z" lane=b',
    'node e "完了" lane=b shape=enddot',
    'd -> x', 'd -> y', 'y -> z', 'x -> e', 'z -> e',
  ],
  '差し戻しの輪の中から出る（後ろのノードが先）': [
    'lane a "A"',
    'node n1 "申請" lane=a', 'node n2 "確認" lane=a shape=decision', 'node n3 "処理" lane=a shape=decision',
    'node e "完了" lane=a shape=enddot',
    'n1 -> n2', 'n2 -> n3', 'n3 -> n1 "差戻"', 'n3 -> e', 'n2 -> e "却下"',
  ],
  '差し戻しの輪の中から出る（前のノードが先）': [
    'lane a "A"',
    'node n1 "申請" lane=a', 'node n2 "確認" lane=a shape=decision', 'node n3 "処理" lane=a shape=decision',
    'node e "完了" lane=a shape=enddot',
    'n1 -> n2', 'n2 -> n3', 'n3 -> n1 "差戻"', 'n2 -> e "却下"', 'n3 -> e',
  ],
  '真下に別の枝のノードがある': [
    'lane a "A"',
    'node d "判定" lane=a shape=decision', 'node x "X" lane=a', 'node e "中止" lane=a shape=enddot',
    'd -> x', 'd -> e',
  ],
  'フェーズをまたいで合流': [
    'lane a "A"', 'phase p1 "1"', 'phase p2 "2"',
    'node d "判定" lane=a phase=p1 shape=decision', 'node x "X" lane=a phase=p2', 'node y "Y" lane=a phase=p2',
    'node e "完了" lane=a phase=p2 shape=enddot',
    'd -> x', 'd -> y', 'd -> e', 'x -> e', 'y -> e',
  ],
  '3つのレーンから合流': [
    'lane a "A"', 'lane b "B"', 'lane c "C"',
    'node d "判定" lane=a shape=decision', 'node x "X" lane=a', 'node y "Y" lane=b',
    'node z "Z" lane=c', 'node z2 "Z2" lane=c', 'node e "完了" lane=b shape=enddot',
    'd -> x', 'd -> y', 'd -> z', 'z -> z2', 'x -> e', 'y -> e', 'z2 -> e',
  ],
  '途中のフェーズで終わる': [
    'lane a "A"', 'phase p1 "1"', 'phase p2 "2"',
    'node d "判定" lane=a phase=p1 shape=decision', 'node x "X" lane=a phase=p2',
    'node e "中止" lane=a phase=p1 shape=enddot',
    'd -> e', 'd -> x',
  ],
};

Object.keys(END_CASES).forEach(name => ['TB', 'LR'].forEach(dir => {
  check(`${dir}: 終了●は全部の接続元より後ろで、中央が揃う（${name}）`, () => {
    const { lay, state } = layoutOf(codeOf(dir, END_CASES[name]));
    const dot = lay.boxById.get('e');
    const from = state.links.filter(l => l.to === 'e').map(l => lay.boxById.get(l.from));
    from.forEach(b => assert.ok(
      mainOf(dir, dot)[0] >= mainOf(dir, b)[1],
      `${b.node.id} より後ろに無い: ●=${mainOf(dir, dot)[0]} / ${b.node.id} の端=${mainOf(dir, b)[1]}`
    ));
    assert.ok(
      from.some(b => Math.abs(centerOf(dir, b) - centerOf(dir, dot)) < 1),
      `どの接続元とも中央が揃っていない: ●=${centerOf(dir, dot)}`
    );
  });
}));

check('終了●は、自分と同じレーンの接続元に揃う', () => {
  const { lay } = layoutOf(codeOf('TB', END_CASES['3つのレーンから合流']));
  assert.strictEqual(centerOf('TB', lay.boxById.get('e')), centerOf('TB', lay.boxById.get('y')));
});

// ---------------------------------------------------------------------------
// 2. フェーズの帯からはみ出さない
// ---------------------------------------------------------------------------

const PHASES = ['lane a "A"', 'lane b "B"', 'phase p1 "1"', 'phase p2 "2"', 'phase p3 "3"'];
const PHASE_CASES = {
  '開始●が途中のフェーズにある': [
    'node x "X" lane=a phase=p1', 'node s "開始" lane=a phase=p2 shape=startdot', 'node y "Y" lane=a phase=p2',
    's -> y', 'x -> y',
  ],
  '終了●が途中のフェーズにある': [
    'node x "X" lane=a phase=p1', 'node e "終了" lane=a phase=p1 shape=enddot', 'node y "Y" lane=a phase=p2',
    'x -> e', 'x -> y',
  ],
  '終了●だけ次のフェーズ': [
    'node x "X" lane=a phase=p1', 'node e "終了" lane=a phase=p2 shape=enddot', 'node y "Y" lane=b phase=p2',
    'x -> y', 'x -> e',
  ],
  '開始●だけ前のフェーズ': [
    'node s "開始" lane=a phase=p1 shape=startdot', 'node z "Z" lane=b phase=p1', 'node x "X" lane=a phase=p2',
    's -> x', 'z -> x',
  ],
  '終了●が2つ先のフェーズ': [
    'node x "X" lane=a phase=p1', 'node y "Y" lane=b phase=p2', 'node e "終了" lane=a phase=p3 shape=enddot',
    'x -> y', 'x -> e', 'y -> e',
  ],
  '終了●と開始●が境目を挟んで並ぶ': [
    'node x "X" lane=a phase=p1', 'node e "終了" lane=a phase=p1 shape=enddot',
    'node s "開始" lane=a phase=p2 shape=startdot', 'node y "Y" lane=a phase=p2',
    'x -> e', 's -> y',
  ],
};

Object.keys(PHASE_CASES).forEach(name => ['TB', 'LR'].forEach(dir => {
  check(`${dir}: 図形が自分のフェーズの帯に収まる（${name}）`, () => {
    const { lay } = layoutOf(codeOf(dir, PHASES.concat(PHASE_CASES[name])));
    lay.boxes.forEach(b => {
      const band = lay.phaseBands.find(pb => pb.phase.id === b.node.phaseId);
      const [lo, hi] = mainOf(dir, b);
      assert.ok(
        lo >= band.start && hi <= band.start + band.size,
        `${b.node.id} (${lo}〜${hi}) が ${band.phase.id} の帯 (${band.start}〜${band.start + band.size}) からはみ出している`
      );
    });
  });
}));

check('phase= を省いた●は、接続先と同じフェーズに入る', () => {
  const { lay } = layoutOf(codeOf('TB', PHASES.concat([
    'node x "X" lane=a phase=p1', 'node y "Y" lane=a phase=p2', 'node e "終了" lane=a shape=enddot',
    'x -> y', 'y -> e',
  ])));
  const band = lay.phaseBands[1], dot = lay.boxById.get('e');
  assert.ok(dot.y >= band.start && dot.y + dot.h <= band.start + band.size, '接続先のフェーズに入っていない');
});

check('開始●が途中のフェーズにしか無ければ、最初のフェーズの前は空かない', () => {
  const { lay } = layoutOf(codeOf('TB', PHASES.concat(PHASE_CASES['開始●が途中のフェーズにある'])));
  assert.strictEqual(lay.phaseBands[0].start, 38, '見出しの帯（38px）のすぐ下から始まっていない');
});

// ---------------------------------------------------------------------------
// 3. 起点も終点も違う線が重ならない
// ---------------------------------------------------------------------------

/* 経路（M x y V y H x …）を線分の配列にほどく */
function segmentsOf(d) {
  const t = d.trim().split(/\s+/);
  const segs = [];
  let x = 0, y = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === 'M') { x = +t[++i]; y = +t[++i]; }
    else if (t[i] === 'H') { const nx = +t[++i]; segs.push([x, y, nx, y]); x = nx; }
    else if (t[i] === 'V') { const ny = +t[++i]; segs.push([x, y, x, ny]); y = ny; }
  }
  return segs;
}

// 同じ向きで 4px 以内に寄り添って走る長さ
function sharedLength(s, q) {
  const v = s[0] === s[2];
  if (v !== (q[0] === q[2])) return 0;
  const ax = v ? 0 : 1, al = 1 - ax;
  if (Math.abs(s[ax] - q[ax]) > 4) return 0;
  return Math.min(Math.max(s[al], s[al + 2]), Math.max(q[al], q[al + 2]))
       - Math.max(Math.min(s[al], s[al + 2]), Math.min(q[al], q[al + 2]));
}

function overlappingLinks(code) {
  const r = Swimlane.render(code);
  assert.ok(r.ok, '描画に失敗: ' + JSON.stringify(r.errors));
  const paths = [...r.svg.matchAll(/class="sl-hit" d="([^"]+)"[^>]*data-idx="(\d+)"/g)]
    .map(m => ({ e: r.state.links[+m[2]], segs: segmentsOf(m[1]) }));
  assert.strictEqual(paths.length, r.state.links.length, '線を全部は拾えていない（描画の形が変わった？）');
  const hits = [];
  paths.forEach((A, i) => paths.slice(i + 1).forEach(B => {
    if (A.e.from === B.e.from || A.e.to === B.e.to) return;   // 束になってよい
    if (A.segs.some(s => B.segs.some(q => sharedLength(s, q) > 8))) {
      hits.push(`${A.e.from}->${A.e.to} と ${B.e.from}->${B.e.to}`);
    }
  }));
  return hits;
}

[
  'フェーズをまたいで合流',
  '差し戻しの輪の中から出る（後ろのノードが先）',
  '差し戻しの輪の中から出る（前のノードが先）',
  '枝の長さが違い、短い方が先に書かれている',
].forEach(name => ['TB', 'LR'].forEach(dir => {
  check(`${dir}: 起点も終点も違う線が重ならない（${name}）`, () => {
    assert.deepStrictEqual(overlappingLinks(codeOf(dir, END_CASES[name])), []);
  });
}));

// 戻りの入力で右（LRでは下）が使えないと、迂回する線は手前側の余白に集まる。
// 余白を奥側にしか足せなかった頃は、ここだけ離せずに残っていた。
const LEAD_SIDE = {
  '迂回と差し戻しが手前側で並ぶ': [
    'lane a "A"',
    'node n0 "N0" lane=a shape=decision', 'node n1 "N1" lane=a shape=decision',
    'node n2 "N2" lane=a', 'node n3 "N3" lane=a', 'node n4 "N4" lane=a',
    'node e "完了" lane=a shape=enddot',
    'n0 -> n1', 'n0 -> n2', 'n2 -> n3', 'n1 -> n4', 'n4 -> n1', 'n4 -> e', 'n2 -> e',
  ],
  '手前側を3本が通る': [
    'lane a "A"', 'phase p0 "P0"', 'phase p1 "P1"',
    'node n0 "N0" lane=a phase=p0', 'node n1 "N1" lane=a phase=p0 shape=decision',
    'node n2 "N2" lane=a phase=p0', 'node n3 "N3" lane=a phase=p0', 'node n4 "N4" lane=a phase=p0',
    'node n5 "N5" lane=a phase=p0', 'node n6 "N6" lane=a phase=p1', 'node n7 "N7" lane=a phase=p1 shape=decision',
    'node n8 "N8" lane=a phase=p1', 'node n9 "N9" lane=a phase=p1', 'node n10 "N10" lane=a phase=p1',
    'node e "完了" lane=a phase=p1 shape=enddot',
    'n0 -> n1', 'n0 -> n2', 'n2 -> n3', 'n2 -> n4', 'n4 -> n5', 'n5 -> n6', 'n5 -> n7', 'n5 -> n8',
    'n7 -> n9', 'n7 -> n10', 'n0 -> n6 "条件"', 'n6 -> n4', 'n10 -> e',
  ],
};
Object.keys(LEAD_SIDE).forEach(name => ['TB', 'LR'].forEach(dir => {
  check(`${dir}: レーンの手前側でも線が重ならない（${name}）`, () => {
    assert.deepStrictEqual(overlappingLinks(codeOf(dir, LEAD_SIDE[name])), []);
  });
}));

check('線が重なっていない図では、レーンは広がらない', () => {
  const r = Swimlane.render(codeOf('TB', END_CASES['3つのレーンから合流']));
  assert.strictEqual(r.width, 204 * 3 + 28, `幅が変わった: ${r.width}`);   // レーン = ノード168 + 余白18×2、外側の余白14×2
});

if (failed) {
  console.error(`\n${failed} test(s) failed.`);
  process.exit(1);
}
console.log('\nAll tests passed.');
