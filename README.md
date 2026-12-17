# swimlane-diagram

**日本語** | [English](./README.en.md)

スイムレーン図（業務フロー図）を、短いテキストから SVG に描くライブラリです。
**依存ライブラリなし・1ファイル**で、ブラウザでも Node.js でも動きます。

![受注から入金までの流れの例](docs/example.svg)

この図は、次のテキスト（`.swim`）から描かれています。

```
swimlane
    title "受注から入金までの流れ"
    direction TB

    lane sales "営業" color=#FFF1E0
    lane back "業務" color=#E6EFFC
    lane ware "倉庫" color=#E7F6EC

    phase p1 "受付"
    phase p2 "出荷"
    phase p3 "請求"

    node s "引合" lane=sales phase=p1 shape=startdot
    node n1 "見積を出す" lane=sales phase=p1
    node n2 "注文を受ける" lane=sales phase=p1 shape=io
    node d1 "与信は足りるか" lane=back phase=p1 shape=decision
    node n3 "条件を見直す" lane=sales phase=p1 color=#FFE0E0
    node n4 "受注を登録する" lane=back phase=p2
    node d2 "在庫はあるか" lane=ware phase=p2 shape=decision
    node n5 "取り寄せる" lane=ware phase=p2 color=#FFF3D6
    node n6 "出荷する" lane=ware phase=p2
    node n7 "請求書を送る" lane=back phase=p3
    node n8 "入金を確認する" lane=back phase=p3
    node e "完了" lane=back phase=p3 shape=enddot

    s -> n1
    n1 => n2
    n2 => d1 "審査を依頼"
    d1 => n4 "OK"
    d1 ==> n3 "NG" color=#D32F2F
    n3 --> n2 "再見積" color=#D32F2F
    n4 => d2 "出荷を指示"
    d2 => n6 "あり"
    d2 ==> n5 "なし" color=#1565C0
    n5 --> n6 "入荷後" color=#1565C0
    n6 --> n7 "出荷を通知"
    n7 => n8
    n8 -> e
```

**誰が（レーン）× いつ（フェーズ）** の交点にノードを置くと、位置と線の通り道は
自動で決まります。座標を書く必要はありません。

上の図には、判断（ひし形）・差し戻し・入出力（平行四辺形）が入っています。
線は4種を使い分けています。**太い実線が本筋**、赤い破線が差し戻し（与信が足りない）、
青い破線が在庫が無いときの迂回、細い破線が連絡（出荷を通知）です。
太さは `=>` と `==>`、色は `color=` で指定します。
線が交わる所は**またいで**通り過ぎ、合流する所は**カーブで寄り添って**1本になります。
通り抜けているのか、集まっているのかが、線の形だけで分かります。

## 使い方

`swimlane.js` を1つ手元に置けば動きます。入手の仕方は3つあります。

```
npm install swimlane-diagram
```

```html
<script src="https://cdn.jsdelivr.net/npm/swimlane-diagram@1.5.1/swimlane.js"></script>
```

このリポジトリの [swimlane.js](swimlane.js) をそのまま置いても構いません。
CDN は**版を固定して**読み込みます（`@1.5.1` を外すと、次の版が出たときに図が変わります）。

### ブラウザ

```html
<script src="swimlane.js"></script>
<div id="diagram"></div>
<script>
  Swimlane.renderTo('#diagram', `swimlane
    lane a "申請者"
    node n1 "申請する" lane=a
    node n2 "承認する" lane=a
    n1 -> n2`);
</script>
```

### Node.js

```js
const Swimlane = require('swimlane-diagram');   // 手元に置いた場合は './swimlane.js'

const result = Swimlane.render(code);
if (result.ok) {
  fs.writeFileSync('diagram.svg', result.svg);
} else {
  console.error(result.errors);   // 行番号つきのエラー
}
```

DOM に依存しないので、ビルドスクリプトや静的サイトの生成でもそのまま使えます。

## `.swim` の書き方

1行目は `swimlane` で始めます。`#` から行末まではコメントです。

| 行 | 意味 |
|---|---|
| `title "受注フロー"` | 図の表題（省略可） |
| `direction TB` | 流れの向き。`TB`（縦）か `LR`（横）。既定は `TB` |
| `lane sales "営業" color=#FFF1E0` | レーン（担当）。`color=` は省略可 |
| `lane sales "営業" #FFF1E0` | 同じ。`color=` を書かない昔からの形も読めます |
| `phase p1 "受付"` | フェーズ（工程）。省略するとレーンだけの図になる |
| `node n1 "見積を出す" lane=sales phase=p1` | ノード。`lane` と `phase` で置き場所を決める |
| `n1 -> n2 "ラベル"` | 接続（実線）。ラベルは省略可 |
| `n1 --> n2` | 接続（破線） |
| `n1 => n2` | 接続（太い実線） |
| `n1 ==> n2` | 接続（太い破線） |

線が1本なら実線、2本なら破線。`=` にすると太くなります。
矢印の前後の空白は、あっても無くてもかまいません（`n1-->n2` でも読めます）。
1行でつなげられるのは2つまでで、`n1 -> n2 -> n3` はエラーになります。

> **Mermaid との違い。** Mermaid のフローチャートでは `-->` が実線、`==>` が太い実線です。
> swimlane-diagram は上の規則（線1本＝実線、2本＝破線）を通すので、どちらも Mermaid とは
> 逆の意味になります。もともと別の記法なので、ここは合わせていません。

ノードに付けられる属性:

| 属性 | 値 |
|---|---|
| `lane=` / `phase=` | レーンID / フェーズID |
| `shape=` | `process`（既定・四角） / `start` / `end`（角丸） / `decision`（ひし形） / `io`（平行四辺形） / `startdot`（●） / `enddot`（◉） |
| `color=` | 色。ノードの塗り |

接続に付けられる属性:

| 属性 | 値 |
|---|---|
| `color=` | 色。線と矢じりの色。ラベルの箱の枠にも使われます。省略すると `#42506B` |

### 色の書き方

`color=` に書けるのは次の3つです。レーン・ノード・接続で共通です。

| 書き方 | 例 |
|---|---|
| 16進 | `#F60` / `#FF6600` / `#FF6600CC`（3・4・6・8桁） |
| 色名 | `tomato` / `rebeccapurple`（CSS の色名147語と `transparent`。大文字小文字は問いません） |
| 関数形 | `rgb(255,102,0)` / `hsl(24,100%,50%)`（**空白を入れずに**書いてください） |

どれにも当てはまらない値はエラーになり、行番号とともに知らせます。

**基本の書き方は `color=` です。** レーンだけは、`color=` を書かずに `#` で始まる16進を
置く昔からの形も読めます（`lane sales "営業" #FFF1E0`）。これは互換のために残しているもので、
**この形で読めるのは16進だけ**です。`lane sales "営業" red` のように `color=` を省いて色名を
書いても色としては扱いません。色名を使うときは `color=` を付けてください。

`generate()`（GUIエディタ）が書き出すのは `color=` の形です。昔の形で読み込んだレーンだけは
その形のまま書き戻すので、既存の `.swim` が勝手に書き換わることはありません。
なお `color=#FFF1E0` は 1.5.0 より前の版でも色として読めます（色名が読めるのは 1.5.0 から）。

## API

```js
Swimlane.render(code)            // → { ok, svg, errors }
Swimlane.renderTo(target, code)  // セレクタか要素に描画して → { ok, svg, errors }
```

細かく扱いたいとき:

| 名前 | 内容 |
|---|---|
| `parse(code)` | `.swim` を解析して `{ state, errors }` を返す |
| `generate(state)` | 状態から `.swim` を組み立てる（GUIエディタ用） |
| `computeLayout(state)` | 座標だけを計算する。描画は含まない |
| `drawSvg(state, layout)` | 計算済みのレイアウトから SVG 文字列を作る |
| `SHAPES` / `LINK_STYLES` | 選べる図形・線種の一覧 |
| `LINK_COLOR` | 線の既定色（`#42506B`） |
| `VERSION` | エンジンのバージョン |

レイアウト計算（`computeLayout`）と描画（`drawSvg`）は分かれているので、
配置の仕組みだけ差し替えることもできます。

## 出力されるSVGについて

- 外部CSS・Webフォントに依存しません。色も書体も SVG の属性として書き込まれるので、
  そのまま `<img>` で読んでも、画像に変換しても見た目が変わりません。
- フェーズを2つ以上置くと、**1つおきに帯がごくわずかに沈みます**（黒を2.5%重ねています）。
  フェーズ名は端の列にしか出ないので、帯が続いたときに何番目かを数えずに済ませるためです。
  レーンの色を計算して暗くするのではなく薄い膜を敷くので、色名や `rgb()` で指定した
  レーンでも同じだけ沈みます。
- 図の下に白い矩形を敷いてあるため、背景が透明になりません。
- 外部リソースを参照しないので、`<canvas>` 経由で PNG にする際も汚染されません。
- 図形の大きさは固定なので、3行に入らないノード名は末尾を `…` で切ります（全角でおよそ24文字、
  ひし形は18文字まで）。切った分は `<title>` を入れてあるので、**マウスを乗せれば全文が読めます**。
  ページに直接 SVG を書き出したとき（`renderTo` など）に効きます。`<img src="...svg">` で読み込むと
  ブラウザがツールチップを出さないので、全文を見せたい場合は SVG をそのまま埋め込んでください。

## 関連するもの

| | |
|---|---|
| [Swimlane GUI Studio](https://tossie85.site/tools/swimlane-gui-studio.html) | ブラウザで動く GUI エディタ。フォームで組み立てて `.swim` を書き出せる |
| [Swimlane GUI Studio（VS Code 拡張）](https://marketplace.visualstudio.com/items?itemName=tossie85.swimlane-gui-studio) | 同じものを VS Code の中で動かす拡張 |
| [Swimlane Diagram Preview（VS Code 拡張）](https://marketplace.visualstudio.com/items?itemName=tossie85.swimlane-diagram-preview) | Markdown のプレビューで ` ```swimlane ` ブロックを図にする拡張 |

## 開発

```
npm test
```

165件の検証が走ります。線の出入りする辺の使い分け（出力は右・下、入力は左・上）、
見出しが帯からはみ出していないこと、フェーズの帯に余白があること、ラベルの上を他の線が通らないこと、
交差と合流が見分けられることなど、**図の読みやすさに直結する性質**を確かめています。
線の記法については、`parse → generate → parse` の往復で意味が変わらないことも見ています。
上の図（`examples/order.swim` と、その英語版）そのものも、この検証を通しています。

```
npm run example
```

README の図（`docs/example.svg`）を `examples/order.swim` から描き直します。
図を変えたときは、手で SVG を直すのではなく、これを走らせます。
同じ図は拡張2本の README にも載せているので、
そちらは `docs/example*.png` を置き換えます（Marketplace は SVG を受け付けないため）。

## ライセンス

[MIT](LICENSE)
