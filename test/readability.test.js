'use strict';

// 図の「読みやすさ」に直結する3点を検証する。
// どれも図としては成立してしまうので、寸法や線の出入りを見るテストでは捕まらない。
//
//   1. ●（開始/終了）のラベルが、隣のノードに貼り付いていないこと
//   2. フェーズの中に、誰も使っていない段が空いたまま残っていないこと
//   3. 接続ラベルの上を、他の接続の線が通っていないこと
//
// 3点とも 2026-11-18 に README の図で見つかったもの。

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

function layoutOf(code) {
  const parsed = Swimlane.parse(code);
  assert.strictEqual(parsed.errors.length, 0, '構文エラー: ' + JSON.stringify(parsed.errors));
  return Swimlane.computeLayout(parsed.state);
}

function boxMap(lay) {
  const m = new Map();
  lay.boxes.forEach(b => m.set(b.node.id, b));
  return m;
}

function svgOf(code) {
  const r = Swimlane.render(code);
  assert.ok(r.ok, '描画に失敗: ' + JSON.stringify(r.errors));
  return r.svg;
}

/* 経路（M x y V y H x …）を線分の配列にほどく */
function segmentsOf(d) {
  const t = String(d).trim().split(/\s+/);
  const segs = [];
  let x = 0, y = 0, i = 0;
  while (i < t.length) {
    const c = t[i++];
    if (c === 'M') { x = +t[i++]; y = +t[i++]; continue; }
    if (c === 'V') { const ny = +t[i++]; segs.push([x, y, x, ny]); y = ny; continue; }
    if (c === 'H') { const nx = +t[i++]; segs.push([x, y, nx, y]); x = nx; continue; }
    if (c === 'L') { const nx = +t[i++], ny = +t[i++]; segs.push([x, y, nx, ny]); x = nx; y = ny; continue; }
  }
  return segs;
}

function segHitsBox([x1, y1, x2, y2], b) {
  const lo = (p, q) => Math.min(p, q), hi = (p, q) => Math.max(p, q);
  if (lo(x1, x2) > b.x + b.w || hi(x1, x2) < b.x) return false;
  if (lo(y1, y2) > b.y + b.h || hi(y1, y2) < b.y) return false;
  return true;
}

// README に載せている図。3点とも、この図で見つかった。
const ORDER_FLOW = [
  'swimlane',
  'title "受注フロー"',
  'lane sales "営業"',
  'lane back "業務"',
  'lane ware "倉庫"',
  'phase p1 "受付"',
  'phase p2 "出荷"',
  'node s "引合" lane=sales phase=p1 shape=startdot',
  'node n1 "見積を出す" lane=sales phase=p1',
  'node n2 "注文を受ける" lane=sales phase=p1 shape=io',
  'node d1 "与信は足りるか" lane=back phase=p1 shape=decision',
  'node n3 "条件を見直す" lane=sales phase=p1',
  'node n4 "受注を登録する" lane=back phase=p2',
  'node n5 "出荷する" lane=ware phase=p2',
  'node e "完了" lane=ware phase=p2 shape=enddot',
  's -> n1',
  'n1 -> n2',
  'n2 -> d1 "審査を依頼"',
  'd1 -> n4 "OK"',
  'd1 -> n3 "NG"',
  'n3 -> n2 "再見積"',
  'n4 -> n5 "出荷を指示"',
  'n5 -> e',
].join('\n');

// ---------------------------------------------------------------------------
// 1. ●のラベルが隣のノードに貼り付かない
// ---------------------------------------------------------------------------

// ●は図形が小さいぶん、ラベルを図形の外（線の側）に添える。
// そのぶん余分に間隔を取らないと、ラベルと次のノードが1つの塊に見える。
// 2026-11-18 時点では 7px しか空いておらず、「引合」が「見積を出す」にくっついていた。
const DOT_LABEL_CLEARANCE = 14;

check('●のラベルと次のノードの間が空いている', () => {
  const lay = layoutOf([
    'swimlane',
    'lane a "担当"',
    'node s "引合" lane=a shape=startdot',
    'node n1 "見積を出す" lane=a',
    'node e "完了" lane=a shape=enddot',
    's -> n1',
    'n1 -> e',
  ].join('\n'));
  const by = boxMap(lay);
  const dot = by.get('s'), next = by.get('n1');
  // ラベルは●の下端 + 13 を基準線に描かれる。文字の下端はおよそ +3。
  const labelBottom = dot.y + dot.h + 16;
  const gap = next.y - labelBottom;
  assert.ok(
    gap >= DOT_LABEL_CLEARANCE,
    `●のラベルの下とノードの上が ${gap}px しか空いていない（${DOT_LABEL_CLEARANCE}px 以上ほしい）`
  );
});

// ---------------------------------------------------------------------------
// 2. 誰も使っていない段が残らない
// ---------------------------------------------------------------------------

check('空いた段が残らず、何も通らない隙間は詰まっている', () => {
  // 段（行）はフェーズの中でレーンをまたいで揃えてある。どのレーンも使っていない段が
  // 残ると、そこだけノード1つ分まるごと余る。別レーンを経由して戻ってくる形で実際に
  // 起きていた（「見積を出す」→「注文を受ける」だけ他の2.7倍空いていた）。
  //
  // 隙間の広さは段ごとに違ってよい。ラベル付きの接続がまたぐ隙間だけを広げ、
  // 何も通らない隙間は詰める（1.3.0）。そのぶん「一定かどうか」では見られないので、
  //   ・ノード2つ分に届く隙間は無い  → 空いた段は無い
  //   ・いちばん狭い隙間は既定どおり → 無駄に広げていない
  // の2つで見る。
  const lay = layoutOf(ORDER_FLOW);
  const rows = [...new Set(
    lay.boxes.filter(b => !Swimlane.isDot(b.node.shape) && b.node.phaseId === 'p1')
             .map(b => b.y)
  )].sort((a, b) => a - b);
  assert.ok(rows.length >= 3, '段が少なすぎて検証にならない: ' + JSON.stringify(rows));
  const pitches = [];
  for (let i = 1; i < rows.length; i++) pitches.push(rows[i] - rows[i - 1]);
  const nodeH = lay.boxes.find(b => !Swimlane.isDot(b.node.shape)).h;
  assert.ok(
    Math.max(...pitches) < nodeH * 2,
    `ノード2つ分に届く隙間がある（空いた段か、広げすぎ）: ${JSON.stringify(pitches)}`
  );
  assert.ok(
    Math.min(...pitches) <= nodeH + 24,
    `何も通らない隙間まで広がっている: ${JSON.stringify(pitches)}`
  );
});

// ---------------------------------------------------------------------------
// 3. ラベルの上を他の線が通らない
// ---------------------------------------------------------------------------

function labelCollisions(code) {
  const svg = svgOf(code);
  // 接続ラベル: 白い箱（height="18"）と、その直後のテキスト。data-pick="link" が付く。
  const boxes = [...svg.matchAll(
    /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="18"[^>]*data-pick="link" data-idx="(\d+)"/g
  )].map(m => ({ x: +m[1], y: +m[2], w: +m[3], h: 18, idx: +m[4] }));
  assert.ok(boxes.length > 0, 'ラベルの箱が1つも見つからない（描画の形が変わった？）');

  // 線: data-idx を持つ path。同じ経路が2本（当たり判定用と見た目用）出るので idx でまとめる。
  const paths = new Map();
  [...svg.matchAll(/<path[^>]*d="([^"]+)"[^>]*data-pick="link" data-idx="(\d+)"/g)]
    .forEach(m => { if (!paths.has(+m[2])) paths.set(+m[2], segmentsOf(m[1])); });

  const hits = [];
  boxes.forEach(b => {
    paths.forEach((segs, idx) => {
      if (idx === b.idx) return;                 // 自分の線の上に載るのは当たり前
      if (segs.some(s => segHitsBox(s, b))) hits.push(`ラベル#${b.idx} を 線#${idx} が通っている`);
    });
  });
  return hits;
}

check('接続ラベルの上を、他の接続の線が通らない', () => {
  const hits = labelCollisions(ORDER_FLOW);
  assert.deepStrictEqual(hits, [], hits.join(' / '));
});

check('戻りの辺が、同じレーンの中に収まる', () => {
  // ラベルを避けるために線のほうを曲げると、同じレーンどうしの戻りが
  // 隣のレーンまで遠回りしてしまう。ラベルをずらす方式に戻した理由。
  const code = [
    'swimlane',
    'lane sales "営業"',
    'lane back "業務"',
    'lane ware "倉庫"',
    'node n1 "見積を出す" lane=sales',
    'node n2 "注文を受ける" lane=sales',
    'node d1 "与信は足りるか" lane=back shape=decision',
    'node n3 "条件を見直す" lane=sales',
    'node n5 "出荷する" lane=ware',
    'n1 -> n2',
    'n2 -> d1 "審査を依頼"',
    'd1 -> n3 "NG"',
    'n3 -> n2 "再見積"',
    'd1 -> n5 "OK"',
  ].join('\n');
  const svg = svgOf(code);
  const lay = layoutOf(code);
  const ware = lay.laneBands[2];
  const back = lay.boxes.find(b => b.node.id === 'n3');
  const idx = [...svg.matchAll(/<path[^>]*d="([^"]+)"[^>]*data-pick="link" data-idx="(\d+)"/g)]
    .find(m => +m[2] === 3);                      // 4本目 = n3 -> n2（戻り）
  assert.ok(idx, '戻りの辺が見つからない');
  const xs = segmentsOf(idx[1]).flatMap(([x1, , x2]) => [x1, x2]);
  const maxX = Math.max(...xs);
  assert.ok(
    maxX < ware.start,
    `戻りの辺が倉庫レーン（x>=${ware.start}）まで回り込んでいる: maxX=${maxX}`
  );
  assert.ok(back, 'ノードが見つからない');
});

// ---------------------------------------------------------------------------
// 4. 見た目の装飾（角丸・またぎ・●のラベルの背景）
// ---------------------------------------------------------------------------

/* 同じ接続につき path が2本出る。class="sl-hit" が判定用（直角）、もう1本が見た目用。 */
function pathPairs(svg) {
  const hit = new Map();
  [...svg.matchAll(/<path class="sl-hit" d="([^"]+)"[^>]*data-idx="(\d+)"/g)]
    .forEach(m => hit.set(+m[2], m[1]));
  const shown = new Map();
  [...svg.matchAll(/<path d="([^"]+)"[^>]*data-pick="link" data-idx="(\d+)"/g)]
    .forEach(m => { if (!shown.has(+m[2])) shown.set(+m[2], m[1]); });
  return { hit, shown };
}

/* d の最初と最後の点 */
function endsOf(d) {
  const nums = [...String(d).matchAll(/[MLQ]\s+([-\d.]+)\s+([-\d.]+)(?:\s+([-\d.]+)\s+([-\d.]+))?/g)];
  const first = nums[0];
  const last = nums[nums.length - 1];
  return {
    start: { x: +first[1], y: +first[2] },
    end: last[3] !== undefined ? { x: +last[3], y: +last[4] } : { x: +last[1], y: +last[2] },
  };
}

/* 見た目の線（角丸とまたぎ入り）が、当たり判定の経路と同じ所から出入りしているか */
function assertSameEnds(svg) {
  const { hit, shown } = pathPairs(svg);
  assert.ok(hit.size > 0 && hit.size === shown.size, '経路の本数が合わない');
  hit.forEach((d, i) => {
    // 判定用は H/V の折れ線、見た目用は M/L/Q。読み方が違うので別々にほどく
    const segs = segmentsOf(d);
    const last = segs[segs.length - 1];
    const a = { start: { x: segs[0][0], y: segs[0][1] }, end: { x: last[2], y: last[3] } };
    const b = endsOf(shown.get(i));
    const far = (p, q) => Math.abs(p.x - q.x) > 0.6 || Math.abs(p.y - q.y) > 0.6;
    assert.ok(!far(a.start, b.start), `線#${i} の根元がずれている: ${JSON.stringify([a.start, b.start])}`);
    assert.ok(!far(a.end, b.end), `線#${i} の矢先がずれている: ${JSON.stringify([a.end, b.end])}`);
  });
}

check('装飾した線が、判定用の経路と同じ所から出て同じ所へ入る', () => {
  assertSameEnds(svgOf(ORDER_FLOW));
});

check('交差している所に、またぎが入る', () => {
  // 関係のない2本が十字に交わる図。またがないと、つながって見える。
  const svg = svgOf([
    'swimlane',
    'lane a "A"',
    'lane b "B"',
    'node p1 "左上" lane=a',
    'node p2 "左下" lane=a',
    'node q1 "右上" lane=b',
    'node q2 "右下" lane=b',
    'p1 -> q2 "下へ"',
    'q1 -> p2 "上へ"',
  ].join('\n'));
  const { hit, shown } = pathPairs(svg);
  let hops = 0;
  hit.forEach((d, i) => {
    const corners = (d.match(/[HV]/g) || []).length - 1;     // 折れ角の数
    const curves = (shown.get(i).match(/Q/g) || []).length;  // 角丸 + またぎ
    hops += Math.max(0, curves - Math.max(0, corners));
  });
  assert.ok(hops >= 1, 'またぎが1つも入っていない（交差しているのに通り抜けている）');
});

/* 直角の経路どうしの交差の数と、見た目の線に入ったまたぎの数を数える。
   またぎ = 角丸ではない Q。角の数だけ Q があるのが素の状態。 */
function crossingsAndHops(svg) {
  const { hit, shown } = pathPairs(svg);
  const segsOf = new Map([...hit].map(([i, d]) => [i, segmentsOf(d)]));

  let crossings = 0;
  segsOf.forEach((aSegs, ai) => {
    aSegs.forEach(h => {
      if (Math.abs(h[1] - h[3]) > 0.5) return;               // 横の区間
      const x1 = Math.min(h[0], h[2]), x2 = Math.max(h[0], h[2]);
      segsOf.forEach((bSegs, bi) => {
        if (bi === ai) return;
        bSegs.forEach(v => {
          if (Math.abs(v[0] - v[2]) > 0.5) return;           // 縦の区間
          const y1 = Math.min(v[1], v[3]), y2 = Math.max(v[1], v[3]);
          const x = v[0], y = h[1];
          if (x < x1 + 3 || x > x2 - 3) return;              // 端の際は数えない
          if (y < y1 + 3 || y > y2 - 3) return;
          crossings++;
        });
      });
    });
  });

  let hops = 0;
  hit.forEach((d, i) => {
    const corners = (d.match(/[HV]/g) || []).length - 1;
    const curves = (shown.get(i).match(/Q/g) || []).length;
    hops += Math.max(0, curves - Math.max(0, corners));
  });

  return { crossings, hops };
}

check('角のすぐ先にある交差も、またぐ', () => {
  // 角を丸めたぶん「またげる範囲」が狭まり、角の直後の交差が素通りしていた。
  // README の図では (340,358) がそれで、角から13pxしか離れていない。
  // 角丸を小さくしてでもまたぐ。交差の数とまたぎの数が合うことで見る。
  const { crossings, hops } = crossingsAndHops(svgOf(ORDER_FLOW));
  assert.ok(crossings > 0, '交差のある図で検証していない');
  assert.strictEqual(hops, crossings, `交差 ${crossings} か所に対して、またぎが ${hops} 個しかない`);
});

check('合流している所は、またがず素通しにする', () => {
  // 2本が同じノードへ入る図。交差と違って、合流はまたいではいけない。
  // またぐと、関係の無い2本が通り過ぎているように見える。
  // この図は途中で1回だけ交差してから合流するので、またぎも1個だけが正しい。
  // 合流までまたいでしまえば2個になる。
  // 1.2.0 までは合流に点を打っていたが、角を丸めてからは寄り添うカーブで
  // 合流と読めるのでやめた。点に頼っていないことも、ここで一緒に見る。
  const svg = svgOf([
    'swimlane',
    'lane a "A"',
    'lane b "B"',
    'node s1 "受付" lane=a',
    'node s2 "再提出" lane=a',
    'node g "審査" lane=b',
    's1 -> g "新規"',
    's2 -> g "再"',
  ].join('\n'));
  const { crossings, hops } = crossingsAndHops(svg);
  assert.strictEqual(crossings, 1, 'この図は1回だけ交差するはず（図の形が変わった？）');
  assert.strictEqual(hops, crossings, `合流の所までまたいでいる（交差 ${crossings} に対してまたぎ ${hops}）`);
  const dots = (svg.match(/<circle[^>]*r="3\.2"/g) || []).length;
  assert.strictEqual(dots, 0, '合流の点が残っている');
});

check('●のラベルに背景の箱が敷かれている', () => {
  // ●から出る線はラベルの真上を通る。箱が無いと線が文字を貫いて読めない。
  const svg = svgOf([
    'swimlane',
    'lane a "担当"',
    'node s "引合" lane=a shape=startdot',
    'node n1 "見積を出す" lane=a',
    's -> n1',
  ].join('\n'));
  // ●のラベルは接続ラベルと違って data-pick を持たない白い箱
  const plain = [...svg.matchAll(/<rect x="[-\d.]+" y="[-\d.]+" width="[\d.]+" height="18" rx="4" fill="#FFFFFF" stroke="#D3E1EF"><\/rect>/g)];
  assert.ok(plain.length >= 1, '●のラベルの背景が無い');
  assert.ok(svg.includes('>引合</text>'), '●のラベルそのものが無い');
});

// ---------------------------------------------------------------------------
// 5. 配っている図そのもの（3つの README に同じものが載る）
// ---------------------------------------------------------------------------

// examples/ の図は、このリポジトリと拡張2本の README に同じものを載せている。
// 図が大きくなるほど、ここまでの観点が崩れていないかを目で追いきれないので、
// 配っている図そのものを通す。docs/example.svg はこの図から作る。
const fs = require('fs');
const path = require('path');

['order.swim', 'order.en.swim'].forEach(name => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'examples', name), 'utf8');

  check(`examples/${name} が描けて、空いた段が残らない`, () => {
    const r = Swimlane.render(code);
    assert.ok(r.ok, '描けない: ' + (r.errors || []).join(' / '));

    const lay = layoutOf(code);
    const nodeH = lay.boxes.find(b => !Swimlane.isDot(b.node.shape)).h;
    const phases = [...new Set(lay.boxes.map(b => b.node.phaseId))];
    phases.forEach(ph => {
      const rows = [...new Set(
        lay.boxes.filter(b => !Swimlane.isDot(b.node.shape) && b.node.phaseId === ph)
                 .map(b => b.y)
      )].sort((a, b) => a - b);
      if (rows.length < 2) return;
      const pitches = [];
      for (let i = 1; i < rows.length; i++) pitches.push(rows[i] - rows[i - 1]);
      // 隙間の広さは段ごとに違ってよい（ラベルがまたぐ隙間だけ広い）。
      // ノード2つ分に届く隙間があれば、誰も使っていない段が残っているということ。
      assert.ok(
        Math.max(...pitches) < nodeH * 2,
        `フェーズ ${ph} にノード2つ分の隙間がある（空いた段か、広げすぎ）: ${JSON.stringify(pitches)}`
      );
    });
  });

  check(`examples/${name} のラベルが、ノードに重ならない`, () => {
    // 戻りの辺のようにノードのすぐ脇を通る線は、ラベルが図形に食い込みやすい
    // （英語版の「Re-quote」が「Revise the terms」に7px重なっていた）。
    const svg = svgOf(code);
    const lay = layoutOf(code);
    const labels = [...svg.matchAll(
      /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="18"[^>]*data-pick="link" data-idx="(\d+)"/g
    )].map(m => ({ x: +m[1], y: +m[2], w: +m[3], h: 18, idx: +m[4] }));
    assert.ok(labels.length > 0, 'ラベルが1つも見つからない（描画の形が変わった？）');
    const hits = [];
    labels.forEach(lb => {
      lay.boxes.forEach(nb => {
        const over = !(lb.x + lb.w <= nb.x || nb.x + nb.w <= lb.x ||
                       lb.y + lb.h <= nb.y || nb.y + nb.h <= lb.y);
        if (over) hits.push(`ラベル#${lb.idx} が ${nb.node.id}(${nb.node.label}) に重なっている`);
      });
    });
    assert.deepStrictEqual(hits, [], hits.join(' / '));
  });

  check(`examples/${name} のラベルの上を、他の線が通らない`, () => {
    const hits = labelCollisions(code);
    assert.deepStrictEqual(hits, [], hits.join(' / '));
  });

  check(`examples/${name} の交差が、すべてまたいである`, () => {
    const { crossings, hops } = crossingsAndHops(svgOf(code));
    assert.ok(crossings > 0, '交差のない図なので、またぎを見られない');
    assert.strictEqual(hops, crossings, `交差 ${crossings} か所に対して、またぎが ${hops} 個`);
  });

  check(`examples/${name} の線が、判定用の経路と同じ所から出入りする`, () => {
    assertSameEnds(svgOf(code));
  });
});

// ---------------------------------------------------------------------------
// 5. 開始/終了の●が、流れの端のノードに揃う
// ---------------------------------------------------------------------------

// 判定から直接●へ引く形（n7 -> n8, n7 -> end, n8 -> end）では、●の相手が2つある。
// 先に書かれた相手（n7）に揃えると、●が n8 と同じ場所に来てしまい、重なり解消で
// 横へ逃げて「前のノードの左肩」に出ていた（2026-11-22）。
// 相手が複数なら、終了●は後ろのノード、開始●は前のノードに揃える。
const BRANCH_TO_END = [
  'swimlane',
  'lane human "人"',
  'lane ai "AI"',
  'phase prepare "準備"',
  'node s "" lane=human phase=prepare shape=startdot',
  'node n1 "環境指定" lane=human phase=prepare',
  'node n7 "言語指定" lane=human phase=prepare shape=decision',
  'node n8 "言語選定" lane=human phase=prepare',
  'node e "" lane=human phase=prepare shape=enddot',
  's -> n1',
  'n1 -> n7',
  'n7 -> n8 "指定あり"',
  'n7 -> e',
  'n8 -> e',
].join('\n');

check('TB: 相手が複数の終了●は、いちばん後ろのノードの真下に置かれる', () => {
  const by = boxMap(layoutOf(BRANCH_TO_END));
  const dot = by.get('e'), last = by.get('n8'), branch = by.get('n7');
  const center = (b) => b.x + b.w / 2;
  assert.ok(
    Math.abs(center(dot) - center(last)) < 1,
    `終了●が最後のノードの真下にない: ●=${center(dot)} / n8=${center(last)}`
  );
  assert.ok(
    dot.y >= last.y + last.h,
    `終了●が最後のノードより下に無い: ●.y=${dot.y} / n8の下端=${last.y + last.h}`
  );
  assert.ok(dot.y > branch.y + branch.h, '終了●が分岐ノードの脇に残っている');
});

check('LR: 相手が複数の終了●は、いちばん後ろのノードの真横に置かれる', () => {
  const by = boxMap(layoutOf('swimlane\ndirection LR\n' + BRANCH_TO_END.split('\n').slice(1).join('\n')));
  const dot = by.get('e'), last = by.get('n8');
  const center = (b) => b.y + b.h / 2;
  assert.ok(
    Math.abs(center(dot) - center(last)) < 1,
    `終了●が最後のノードの真横にない: ●=${center(dot)} / n8=${center(last)}`
  );
  assert.ok(
    dot.x >= last.x + last.w,
    `終了●が最後のノードより右に無い: ●.x=${dot.x} / n8の右端=${last.x + last.w}`
  );
});

check('相手が複数の開始●は、いちばん前のノードの真上に置かれる', () => {
  // 開始●から最初のノードと、その先のノードの両方へ引いた形（s -> n1, s -> n2, n1 -> n2）。
  const by = boxMap(layoutOf([
    'swimlane',
    'lane a "担当"',
    'node s "" lane=a shape=startdot',
    'node n1 "受け付ける" lane=a',
    'node n2 "処理する" lane=a',
    's -> n1',
    's -> n2',
    'n1 -> n2',
  ].join('\n')));
  const dot = by.get('s'), first = by.get('n1');
  const center = (b) => b.x + b.w / 2;
  assert.ok(
    Math.abs(center(dot) - center(first)) < 1,
    `開始●が最初のノードの真上にない: ●=${center(dot)} / n1=${center(first)}`
  );
  assert.ok(dot.y + dot.h <= first.y, '開始●が最初のノードより上に無い');
});

check('●が、どのノードとも重ならない', () => {
  const lay = layoutOf(BRANCH_TO_END);
  const dots = lay.boxes.filter(b => Swimlane.isDot(b.node.shape));
  const nodes = lay.boxes.filter(b => !Swimlane.isDot(b.node.shape));
  const hits = [];
  dots.forEach(d => nodes.forEach(n => {
    const over = !(d.x + d.w <= n.x || n.x + n.w <= d.x || d.y + d.h <= n.y || n.y + n.h <= d.y);
    if (over) hits.push(`●(${d.node.id}) が ${n.node.id} に重なっている`);
  }));
  assert.deepStrictEqual(hits, [], hits.join(' / '));
});

// ---------------------------------------------------------------------------
// 6. 線とラベルが、レーンの帯からはみ出さない
// ---------------------------------------------------------------------------

/* レーンの帯どうしは隙間なく隣接している（境界＝区切り線そのもの）。
   横へ逃がすチャネルが「ノードの端 + 18px」固定だったため、1列しかないレーンでは
   その18pxがちょうど帯の端と一致し、迂回する線が区切り線の上を走っていた
   （TB で x=336、LR で y=132 — どちらも人／AI の境界そのもの）。
   ラベルも帯からはみ出して、隣のレーンの持ち物に見えていた（2026-11-22）。 */

function laneIdxOfNode(state, id) {
  const n = state.nodes.find(q => q.id === id);
  const lid = (n && n.laneId) || (state.lanes[0] && state.lanes[0].id);
  return state.lanes.findIndex(l => l.id === lid);
}

/* レーンの帯は、描いた SVG から読む。
   長いラベルがあると2周目のレイアウトで帯が広がるので、
   computeLayout（1周目）の値と食い違うことがある。 */
function bandsOf(svg, dir) {
  return [...svg.matchAll(
    /<g data-pick="lane" data-idx="(\d+)"><rect class="sl-shape" x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/g
  )]
    .sort((a, b) => +a[1] - +b[1])
    .map(m => (dir === 'TB' ? { start: +m[2], size: +m[4] } : { start: +m[3], size: +m[5] }));
}

/* 当たり判定用の経路（直角のみ）を data-idx ごとに返す */
function hitPathsOf(svg) {
  const m = new Map();
  [...svg.matchAll(/<path class="sl-hit" d="([^"]+)"[^>]*data-idx="(\d+)"/g)]
    .forEach(x => m.set(+x[2], x[1]));
  return m;
}

function laneEscapes(code) {
  const parsed = Swimlane.parse(code);
  assert.strictEqual(parsed.errors.length, 0, '構文エラー: ' + JSON.stringify(parsed.errors));
  const dir = parsed.state.direction;
  const svg = svgOf(code);
  const bands = bandsOf(svg, dir);
  const hits = hitPathsOf(svg);
  const out = [];
  parsed.state.links.forEach((e, i) => {
    const la = laneIdxOfNode(parsed.state, e.from);
    const lb = laneIdxOfNode(parsed.state, e.to);
    if (la < 0 || la !== lb || !bands[la]) return;   // またぐ接続は帯の外を通ってよい
    const band = bands[la];
    segmentsOf(hits.get(i) || '').forEach(([x1, y1, x2, y2]) => {
      const vals = dir === 'TB' ? [x1, x2] : [y1, y2];
      const lo = Math.min(...vals), hi = Math.max(...vals);
      if (hi > band.start + band.size + 0.01 || lo < band.start - 0.01) {
        out.push(`線 ${e.from}->${e.to} が帯(${band.start}..${band.start + band.size})の外を通る: ${lo}..${hi}`);
      }
    });
  });
  return out;
}

function labelsOutsideLanes(code) {
  const parsed = Swimlane.parse(code);
  const dir = parsed.state.direction;
  const svg = svgOf(code);
  const bands = bandsOf(svg, dir);
  const boxes = [...svg.matchAll(
    /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="18"[^>]*data-pick="link" data-idx="(\d+)"/g
  )].map(m => ({ x: +m[1], y: +m[2], w: +m[3], h: 18, idx: +m[4] }));
  const out = [];
  boxes.forEach(b => {
    const e = parsed.state.links[b.idx];
    if (!e) return;
    const idx = [
      laneIdxOfNode(parsed.state, e.from),
      laneIdxOfNode(parsed.state, e.to),
    ].filter(k => k >= 0 && bands[k]);
    if (!idx.length) return;
    const lo = dir === 'TB' ? b.x : b.y;
    const hi = dir === 'TB' ? b.x + b.w : b.y + b.h;
    // どちらかのレーンの帯に丸ごと収まっていればよい
    const fits = idx.some(k => {
      const band = bands[k];
      return lo >= band.start - 0.01 && hi <= band.start + band.size + 0.01;
    });
    if (!fits) out.push(`ラベル "${e.label}"(${e.from}->${e.to}) がどのレーンの帯にも収まらない: ${lo.toFixed(1)}..${hi.toFixed(1)}`);
  });
  return out;
}

['TB', 'LR'].forEach(dir => {
  const code = [
    'swimlane',
    'direction ' + dir,
    'lane human "人"',
    'lane ai "AI"',
    'node s "" lane=human shape=startdot',
    'node n1 "環境指定" lane=human',
    'node n7 "言語指定" lane=human shape=decision',
    'node n8 "言語選定" lane=human',
    'node e "" lane=human shape=enddot',
    's -> n1',
    'n1 -> n7',
    'n7 -> n8 "指定あり"',
    'n7 -> e "指定なし"',
    'n8 -> e',
  ].join('\n');

  check(`${dir}: 同じレーンで完結する線が、レーンの帯からはみ出さない`, () => {
    const hits = laneEscapes(code);
    assert.deepStrictEqual(hits, [], hits.join(' / '));
  });

  check(`${dir}: 分岐のラベルが、レーンの帯に収まる`, () => {
    const hits = labelsOutsideLanes(code);
    assert.deepStrictEqual(hits, [], hits.join(' / '));
  });
});

check('戻りの辺も、レーンの帯の中に収まる', () => {
  // 「再見積」の戻りが、営業レーンと業務レーンの区切り線の上を走っていた
  const hits = laneEscapes(ORDER_FLOW);
  assert.deepStrictEqual(hits, [], hits.join(' / '));
});

['order.swim', 'order.en.swim'].forEach(name => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'examples', name), 'utf8');

  check(`examples/${name} の線が、レーンの帯からはみ出さない`, () => {
    const hits = laneEscapes(code);
    assert.deepStrictEqual(hits, [], hits.join(' / '));
  });

  check(`examples/${name} のラベルが、レーンの帯に収まる`, () => {
    const hits = labelsOutsideLanes(code);
    assert.deepStrictEqual(hits, [], hits.join(' / '));
  });
});

// ---------------------------------------------------------------------------
// 7. 長い分岐ラベルは、そのレーンだけ広げて収める（2パス）
// ---------------------------------------------------------------------------

/* ラベルが帯に収まらなかったときだけ、そのレーンに余白を足して引き直す。
   収まっているうちは1周で終わるので、短いラベルの図は1pxも変わらない。 */

const LONG_BRANCH = (label) => [
  'swimlane',
  'lane human "人"',
  'lane ai "AI"',
  'node n7 "言語指定" lane=human shape=decision',
  'node n8 "言語選定" lane=human',
  'node e "" lane=human shape=enddot',
  'n7 -> n8 "指定あり"',
  `n7 -> e "${label}"`,
  'n8 -> e',
].join('\n');

function laneWidthOf(code) {
  const svg = svgOf(code);
  const m = [...svg.matchAll(
    /<g data-pick="lane" data-idx="(\d+)"><rect class="sl-shape" x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/g
  )].find(x => +x[1] === 0);
  assert.ok(m, 'レーンの矩形が見つからない（描画の形が変わった？）');
  const parsed = Swimlane.parse(code);
  return parsed.state.direction === 'TB' ? +m[4] : +m[5];
}

check('短いラベルなら、レーンは広がらない', () => {
  const w = laneWidthOf(LONG_BRANCH('指定なし'));
  assert.strictEqual(w, 204, `レーンが広がっている: ${w}px（ノード168 + 余白18×2 = 204 のはず）`);
});

check('長いラベルなら、そのレーンだけ広げて帯に収める', () => {
  const code = LONG_BRANCH('ああああああああああ');   // 全角10文字
  const w = laneWidthOf(code);
  assert.ok(w > 204, `レーンが広がっていない: ${w}px`);
  const hits = labelsOutsideLanes(code);
  assert.deepStrictEqual(hits, [], hits.join(' / '));
});

check('examples の寸法は、2パスが入っても変わらない', () => {
  // 既存の図はすべて1周目で収まる。2周目が走ると寸法が動くので、その見張り
  ['order.swim', 'order.en.swim'].forEach(name => {
    const code = fs.readFileSync(path.join(__dirname, '..', 'examples', name), 'utf8');
    const r = Swimlane.render(code);
    assert.ok(r.ok, '描けない');
    assert.strictEqual(r.width, 772, `${name} の幅が変わった: ${r.width}`);
  });
});

// ---------------------------------------------------------------------------
// 8. 入りきらない文字は、ホバーで全文が読める
// ---------------------------------------------------------------------------

/* 図形の大きさは固定なので、3行に入らないノード名は「…」で切っている。
   切った分は <title>（SVG標準のツールチップ）で全文を読めるようにする。 */

function nodeTitles(svg) {
  return [...svg.matchAll(/<g data-pick="node" data-idx="\d+"><title>([^<]*)<\/title>/g)].map(m => m[1]);
}

const NODE_CODE = (label, shape) => [
  'swimlane',
  'lane a "担当"',
  `node n1 "${label}" lane=a${shape ? ' shape=' + shape : ''}`,
  'node n2 "次" lane=a',
  'n1 -> n2',
].join('\n');

check('3行に収まる名前には、ホバーの全文を付けない', () => {
  // 全角24文字 = 半角48幅 = 16幅 × 3行 でちょうど収まる
  const svg = svgOf(NODE_CODE('あ'.repeat(24)));
  assert.deepStrictEqual(nodeTitles(svg), [], '切れていないのに <title> が付いている');
});

check('切れた名前には、ホバーで全文が出る', () => {
  const label = 'あ'.repeat(25);
  const svg = svgOf(NODE_CODE(label));
  assert.ok(svg.includes('…'), '図の中で「…」に切られていない（前提が崩れた）');
  assert.deepStrictEqual(nodeTitles(svg), [label], 'ホバーの全文が合わない');
});

check('ひし形も、切れたら全文が出る', () => {
  const label = 'あ'.repeat(20);                        // ひし形は1行12幅 × 3行
  assert.deepStrictEqual(nodeTitles(svgOf(NODE_CODE(label, 'decision'))), [label]);
  assert.deepStrictEqual(nodeTitles(svgOf(NODE_CODE('あ'.repeat(18), 'decision'))), []);
});

check('ホバーの全文は、<title> の最初の子として入る', () => {
  // <title> が <g> の先頭に無いと、ブラウザがツールチップを出さないことがある
  const svg = svgOf(NODE_CODE('あ'.repeat(30)));
  assert.ok(
    /<g data-pick="node" data-idx="\d+"><title>/.test(svg),
    '<title> が <g> の直後に無い'
  );
});

check('ホバーの全文も、記号をエスケープして出す', () => {
  const label = '<&>'.repeat(20);
  const svg = svgOf(NODE_CODE(label));
  assert.ok(svg.includes('<title>' + '&lt;&amp;&gt;'.repeat(20) + '</title>'), 'エスケープされていない');
  assert.ok(!/<title>[^<]*<(?!\/title>)/.test(svg), '素の < が <title> の中に残っている');
});

check('examples には、ホバーの全文が出ない（どれも切れていない）', () => {
  ['order.swim', 'order.en.swim'].forEach(name => {
    const code = fs.readFileSync(path.join(__dirname, '..', 'examples', name), 'utf8');
    assert.deepStrictEqual(nodeTitles(svgOf(code)), [], `${name} に <title> が出ている`);
  });
});

if (failed) {
  console.error(`\n${failed} test(s) failed.`);
  process.exit(1);
}
console.log('\nAll tests passed.');
