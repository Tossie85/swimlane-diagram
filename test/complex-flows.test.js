'use strict';

// 分岐・差し戻し・終了●が多い図での見え方を検証する。
//
//   1. 線の両端が、図形の実際の辺に付いていること（ひし形・平行四辺形は斜めの辺）
//   2. 差し戻しが何か所かへ返っても、前向きの線の順に並ぶこと
//   3. 線が、ほかのノードの裏を通らないこと
//   4. ●の名前が、ほかの●の名前・図形・接続のラベルと重ならないこと
//      また、その名前の裏をほかの線が通らないこと
//   5. 同じ点から線が出て、同じ点へ別の線が入らないこと
//   6. 行き先の違う線が、重なって1本に見えないこと
//   7. ラベルが、ほかの線の折れ曲がりと矢じりを隠さないこと
//   8. 線が、ノードのふちに貼り付いて走らないこと
//
// どれも 2026-12-18 に、複雑な図を並べて見つかったもの。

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

const CASES = {
  '並行作業のそれぞれへ差し戻す': `
lane a "担当"
lane b "上長"
node s "" lane=a shape=startdot
node a1 "下書き" lane=a
node a2 "図を作る" lane=a
node a3 "表を作る" lane=a
node a4 "文章を書く" lane=a
node a5 "まとめる" lane=a
node a7 "誤りはあるか" lane=a shape=decision
node b1 "確認する" lane=b
s -> a1
a1 -> a2 "図"
a1 -> a3 "表"
a1 -> a4 "本文"
a2 -> a5
a3 -> a5
a4 -> a5
a5 -> a7
a7 --> a2 "図が違う"
a7 --> a3 "表が違う"
a7 --> a4 "文章が違う"
a7 => b1 "なし"`,
  '1つの分岐から5本': `
lane a "申請"
lane b "総務" 
lane c "担当"
phase p1 "受付"
phase p2 "対応"
node h "種類は" lane=b phase=p1 shape=decision
node c1 "買う" lane=c phase=p2
node c2 "手配する" lane=c phase=p2
node c3 "作る" lane=c phase=p2
node c4 "回答する" lane=b phase=p2
node c5 "差し戻す" lane=a phase=p2 shape=io
h -> c1 "備品"
h -> c2 "出張"
h -> c3 "入館証"
h -> c4 "その他"
h --> c5 "不備"`,
  '終了●が並び、どれにも名前がある': `
lane a "受付"
lane b "審査"
lane c "事務"
phase p1 "受付"
phase p2 "審査"
node s1 "窓口で申し込み" lane=a phase=p1 shape=startdot
node s2 "郵送で申し込み" lane=c phase=p1 shape=startdot
node a1 "内容を見る" lane=a phase=p1 shape=decision
node a2 "書類をそろえる" lane=c phase=p1
node b1 "審査する" lane=b phase=p2 shape=decision
node c1 "契約する" lane=c phase=p2
node e0 "受付不可" lane=a phase=p1 shape=enddot
node e1 "契約成立" lane=c phase=p2 shape=enddot
node e2 "審査で否決" lane=b phase=p2 shape=enddot
node e3 "本人が取り下げ" lane=c phase=p2 shape=enddot
s1 -> a1 "申込書"
s2 -> a2 "封書"
a2 -> a1 "転記"
a1 --> e0 "対象外"
a1 -> b1 "受理"
b1 => c1 "可決"
b1 --> e2 "否決"
b1 --> e3 "取り下げ"
c1 --> e3 "契約前に取り下げ"
c1 -> e1`,
  '輪の出口へ横から合流する': `
lane a "バッチ"
node n3 "つながったか" lane=a shape=decision
node n4 "待つ" lane=a
node n5 "1件読む" lane=a
node n6 "正しいか" lane=a shape=decision
node n8 "重複か" lane=a shape=decision
node n7 "登録する" lane=a
node n9 "上書きする" lane=a
node n10 "エラーに記録" lane=a
node n11 "まだあるか" lane=a shape=decision
node n12 "閉じる" lane=a
n3 --> n4 "いいえ"
n3 -> n5 "はい"
n5 -> n6
n6 -> n8 "はい"
n6 --> n10 "いいえ"
n8 -> n7 "いいえ"
n8 -> n9 "はい"
n7 -> n11
n9 -> n11
n10 -> n11
n11 --> n5 "はい"
n11 -> n12 "いいえ"`,
  '1つの分岐に集まって5方向へ散る': `
lane a "申請部門"
lane b "総務"
lane c "各担当"
phase p1 "受付"
phase p2 "振り分け"
phase p3 "対応"
node a1 "備品の申請" lane=a phase=p1
node a2 "出張の申請" lane=a phase=p1
node a3 "入館証の申請" lane=a phase=p1
node a4 "その他の相談" lane=a phase=p1
node h "申請の種類を見分ける" lane=b phase=p2 shape=decision
node c1 "備品を買う" lane=c phase=p3
node c2 "切符を手配する" lane=c phase=p3
node c3 "入館証を作る" lane=c phase=p3
node c4 "個別に回答する" lane=b phase=p3
node c5 "差し戻す" lane=a phase=p3
node r "結果を記録する" lane=b phase=p3
node e "完了" lane=b phase=p3 shape=enddot
a1 -> h "備品"
a2 -> h "出張"
a3 -> h "入館証"
a4 -> h "その他"
h -> c1 "備品"
h -> c2 "出張"
h -> c3 "入館証"
h -> c4 "その他"
h --> c5 "不備" color=#D32F2F
c5 --> a1 "再申請" color=#D32F2F
c1 -> r "購入済み"
c2 -> r "手配済み"
c3 -> r "発行済み"
c4 -> r
r -> e`,
};

const num = (s, n) => +s.match(new RegExp('(?:^| )' + n + '="(-?[\\d.]+)"'))[1];
const rectOf = (s) => ({ x: num(s, 'x'), y: num(s, 'y'), w: num(s, 'width'), h: num(s, 'height') });
const overlap = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5
                       && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;

// 描いた SVG から、図形・●の名前・線・ラベルを読み取る
function draw(name, dir) {
  const r = Swimlane.render(`swimlane\ndirection ${dir}${CASES[name]}`);
  assert.ok(r.ok, r.errors.join(' / '));
  const shapes = new Map(), names = [];
  for (const m of r.svg.matchAll(/<g data-pick="node" data-idx="(\d+)">([\s\S]*?)<\/g>/g)) {
    const node = r.state.nodes[+m[1]], body = m[2];
    let box, pts = null, c;
    if ((c = body.match(/<circle class="sl-shape"([^>]*)/))) {
      const q = num(c[1], 'r');
      box = { x: num(c[1], 'cx') - q, y: num(c[1], 'cy') - q, w: q * 2, h: q * 2 };
      const t = body.match(/<rect([^>]*)/);
      if (t) names.push({ id: node.id, ...rectOf(t[1]) });
    } else if ((c = body.match(/<polygon class="sl-shape" points="([^"]+)"/))) {
      pts = c[1].split(' ').map(p => p.split(',').map(Number));
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      box = { x: Math.min(...xs), y: Math.min(...ys) };
      box.w = Math.max(...xs) - box.x; box.h = Math.max(...ys) - box.y;
    } else {
      box = rectOf(body.match(/<rect class="sl-shape"([^>]*)/)[1]);
    }
    shapes.set(node.id, { id: node.id, box, pts });
  }
  const links = [...r.svg.matchAll(/class="sl-hit" d="([^"]+)"[^>]*data-idx="(\d+)"/g)].map(m => {
    const t = m[1].split(/\s+/), p = [[+t[1], +t[2]]];
    for (let i = 3; i < t.length; i += 2) {
      const [x, y] = p[p.length - 1];
      p.push(t[i] === 'H' ? [+t[i + 1], y] : [x, +t[i + 1]]);
    }
    return { link: r.state.links[+m[2]], p };
  });
  const labels = [...r.svg.matchAll(/<rect ([^>]*rx="4"[^>]*data-pick="link" data-idx="(\d+)")/g)]
    .map(m => ({ link: r.state.links[+m[2]], ...rectOf(m[1]) }));
  const arrows = [...r.svg.matchAll(/class="sl-arrow" points="([^"]+)"/g)].map(m => {
    const pts = m[1].split(' ').map(p => p.split(',').map(Number));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  });
  return { shapes, names, links, labels, arrows };
}

// 点から図形の輪郭までの距離
function toOutline({ box, pts }, [x, y]) {
  const ring = pts || [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]];
  return Math.min(...ring.map(([x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - x1 - dx * t, y - y1 - dy * t);
  }));
}
const segs = (p) => p.slice(1).map((q, i) => [...p[i], ...q]);
// 平行な2つの線分が、near 未満の近さで並んで走る長さ
function alongside(s, q, near) {
  const v = s[0] === s[2], ax = v ? 0 : 1, al = 1 - ax;
  if (s[ax] !== s[ax + 2] || q[ax] !== q[ax + 2] || Math.abs(s[ax] - q[ax]) >= near) return 0;
  return Math.max(0, Math.min(Math.max(s[al], s[al + 2]), Math.max(q[al], q[al + 2]))
                   - Math.max(Math.min(s[al], s[al + 2]), Math.min(q[al], q[al + 2])));
}
const arrow = (l) => `${l.from}→${l.to}`;

Object.keys(CASES).forEach(name => ['TB', 'LR'].forEach(dir => {
  check(`${dir}: 線の両端が図形の辺に付いている（${name}）`, () => {
    const { shapes, links } = draw(name, dir);
    links.forEach(({ link, p }) => [[link.from, p[0]], [link.to, p[p.length - 1]]].forEach(([id, pt]) => {
      if (/^[se]\d?$/.test(id)) return;   // ●は丸の外周なので別扱い
      const d = toOutline(shapes.get(id), pt);
      assert.ok(d < 1, `${arrow(link)} の端が ${id} の辺から ${d.toFixed(1)}px 離れている`);
    }));
  });

  check(`${dir}: 線がほかのノードの裏を通らない（${name}）`, () => {
    const { shapes, links } = draw(name, dir);
    links.forEach(({ link, p }) => shapes.forEach(({ id, box }) => {
      if (id === link.from || id === link.to) return;
      p.slice(1).forEach((q, i) => {
        const s = { x: Math.min(q[0], p[i][0]) - 0.5, y: Math.min(q[1], p[i][1]) - 0.5 };
        s.w = Math.max(q[0], p[i][0]) + 0.5 - s.x; s.h = Math.max(q[1], p[i][1]) + 0.5 - s.y;
        assert.ok(!overlap(s, { x: box.x + 1, y: box.y + 1, w: box.w - 2, h: box.h - 2 }), `${arrow(link)} が ${id} の裏を通る`);
      });
    }));
  });

  check(`${dir}: ●の名前が何とも重ならない（${name}）`, () => {
    const { shapes, names, labels } = draw(name, dir);
    names.forEach((n, i) => {
      names.slice(i + 1).forEach(m => assert.ok(!overlap(n, m), `${n.id} と ${m.id} の名前が重なる`));
      shapes.forEach(s => assert.ok(s.id === n.id || !overlap(n, s.box), `${n.id} の名前が ${s.id} に重なる`));
      labels.forEach(l => assert.ok(!overlap(n, l), `${n.id} の名前が「${l.link.label}」に重なる`));
    });
  });

  check(`${dir}: 線がほかの●の名前の裏を通らない（${name}）`, () => {
    const { names, links } = draw(name, dir);
    links.forEach(({ link, p }) => names.forEach(n => {
      if (n.id === link.from || n.id === link.to) return;
      segs(p).forEach(([x1, y1, x2, y2]) => {
        const s = { x: Math.min(x1, x2) - 0.5, y: Math.min(y1, y2) - 0.5, w: Math.abs(x2 - x1) + 1, h: Math.abs(y2 - y1) + 1 };
        assert.ok(!overlap(s, n), `${arrow(link)} が ${n.id} の名前の裏を通る`);
      });
    }));
  });

  check(`${dir}: 矢じりが●の名前に隠れない（${name}）`, () => {
    const { names, arrows, links } = draw(name, dir);
    assert.strictEqual(arrows.length, links.length, '矢じりの数が線の数と合わない');
    names.forEach(n => arrows.forEach(a => assert.ok(!overlap(n, a), `${n.id} の名前が矢じりを隠している`)));
  });

  check(`${dir}: 行き先の違う線が重ならない（${name}）`, () => {
    const { links } = draw(name, dir);
    links.forEach((a, i) => links.slice(i + 1).forEach(b => {
      if (a.link.to === b.link.to) return;
      segs(a.p).forEach(s => segs(b.p).forEach(q => {
        const n = alongside(s, q, 4);
        assert.ok(n <= 12, `${arrow(a.link)} と ${arrow(b.link)} が ${n.toFixed(0)}px 重なる`);
      }));
    }));
  });

  check(`${dir}: ラベルがほかの線の折れ曲がりを隠さない（${name}）`, () => {
    const { links, labels } = draw(name, dir);
    labels.forEach(l => links.forEach(({ link, p }) => {
      if (link === l.link) return;
      p.slice(1, -1).forEach(([x, y]) => assert.ok(
        !(x > l.x && x < l.x + l.w && y > l.y && y < l.y + l.h),
        `「${l.link.label}」(${arrow(l.link)}) が ${arrow(link)} の折れ曲がりを隠す`));
    }));
  });

  check(`${dir}: 線がノードのふちに貼り付かない（${name}）`, () => {
    const { shapes, links } = draw(name, dir);
    links.forEach(({ link, p }) => segs(p).slice(1, -1).forEach(s => shapes.forEach(({ id, box }) => {
      const { x, y, w, h } = box;
      [[x, y, x + w, y], [x, y + h, x + w, y + h], [x, y, x, y + h], [x + w, y, x + w, y + h]].forEach(e => {
        const n = alongside(s, e, 4);
        assert.ok(n <= 12, `${arrow(link)} が ${id} のふちに ${n.toFixed(0)}px 貼り付く`);
      });
    })));
  });

  check(`${dir}: 同じ点で出入りしない（${name}）`, () => {
    const { links } = draw(name, dir);
    links.forEach(a => links.forEach(b => {
      if (a.link.from !== b.link.to) return;
      const [x, y] = a.p[0], [u, v] = b.p[b.p.length - 1];
      assert.ok(Math.abs(x - u) > 2 || Math.abs(y - v) > 2, `${arrow(a.link)} の根元に ${arrow(b.link)} が入る`);
    }));
  });
}));

['TB', 'LR'].forEach(dir => check(`${dir}: 差し戻しが何か所へ返っても、前向きの線の順に並ぶ`, () => {
  const { shapes, links } = draw('並行作業のそれぞれへ差し戻す', dir);
  const at = (id) => { const b = shapes.get(id).box; return dir === 'TB' ? b.y : b.x; };
  links.filter(l => l.link.style === 'solid').forEach(({ link }) => {
    if (link.from === 's') return;
    assert.ok(at(link.to) > at(link.from), `${link.to} が ${link.from} より前にある`);
  });
}));

check('輪の入口が後に書かれていても、入口から並ぶ', () => {
  const { state } = Swimlane.parse(`swimlane
lane a "A"
lane b "B"
node x "点検" lane=a
node y "準備" lane=a
node z "実施" lane=a
node s "受付" lane=b
s -> y
y -> z
z -> x
x -> y "やり直し"`);
  const lay = Swimlane.computeLayout(state);
  const y = (id) => lay.boxById.get(id).y;
  assert.ok(y('y') < y('z') && y('z') < y('x'), `準備=${y('y')} 実施=${y('z')} 点検=${y('x')}`);
});

if (failed) {
  console.error(`\n${failed} test(s) failed.`);
  process.exit(1);
}
console.log('\nAll tests passed.');
