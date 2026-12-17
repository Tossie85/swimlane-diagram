# swimlane-diagram

**English** | [日本語](./README.md)

A library that draws swimlane diagrams (cross-functional flowcharts) as SVG from a few lines of
plain text. **No dependencies, a single file**, and it runs both in the browser and in Node.js.

![Example: from order to payment](docs/example.en.svg)

The diagram above is drawn from this text (`.swim`):

```
swimlane
    title "From order to payment"
    direction TB

    lane sales "Sales" color=#FFF1E0
    lane back "Back office" color=#E6EFFC
    lane ware "Warehouse" color=#E7F6EC

    phase p1 "Intake"
    phase p2 "Fulfillment"
    phase p3 "Billing"

    node s "Inquiry" lane=sales phase=p1 shape=startdot
    node n1 "Send a quote" lane=sales phase=p1
    node n2 "Take the order" lane=sales phase=p1 shape=io
    node d1 "Credit approved?" lane=back phase=p1 shape=decision
    node n3 "Revise the terms" lane=sales phase=p1 color=#FFE0E0
    node n4 "Register the order" lane=back phase=p2
    node d2 "In stock?" lane=ware phase=p2 shape=decision
    node n5 "Order from supplier" lane=ware phase=p2 color=#FFF3D6
    node n6 "Ship it" lane=ware phase=p2
    node n7 "Send the invoice" lane=back phase=p3
    node n8 "Confirm payment" lane=back phase=p3
    node e "Done" lane=back phase=p3 shape=enddot

    s -> n1
    n1 => n2
    n2 => d1 "Ask for review"
    d1 => n4 "OK"
    d1 ==> n3 "NG" color=#D32F2F
    n3 --> n2 "Re-quote" color=#D32F2F
    n4 => d2 "Request shipment"
    d2 => n6 "Yes"
    d2 ==> n5 "No" color=#1565C0
    n5 --> n6 "On arrival" color=#1565C0
    n6 --> n7 "Shipment notice"
    n7 => n8
    n8 -> e
```

Put a node at the crossing of **who (lane) × when (phase)**, and the position and the route of every
line are worked out for you. You never write coordinates.

The example uses decisions (diamonds), a rework loop and input/output (parallelograms). It also
uses all four line types: a **thick solid line for the main path**, a red dashed one for the rework
loop, a blue one for the detour taken when stock runs out, and a thin dashed one for a notice.
Thickness comes from `=>` and `==>`, colour from `color=`. Where lines cross, one **hops over** the other; where they merge, they
**curve into one**. So you can tell from the shape of a line alone whether it passes by or joins in.

## Getting it

A single `swimlane.js` is all you need. There are three ways to get it.

```
npm install swimlane-diagram
```

```html
<script src="https://cdn.jsdelivr.net/npm/swimlane-diagram@1.5.1/swimlane.js"></script>
```

You can also drop [swimlane.js](swimlane.js) from this repository onto your own server.
**Pin the version** when you load it from a CDN (without `@1.5.1`, your diagram may look different
once the next release lands).

### Browser

```html
<script src="swimlane.js"></script>
<div id="diagram"></div>
<script>
  Swimlane.renderTo('#diagram', `swimlane
    lane a "Applicant"
    node n1 "Submit a request" lane=a
    node n2 "Approve it" lane=a
    n1 -> n2`);
</script>
```

### Node.js

```js
const Swimlane = require('swimlane-diagram');   // './swimlane.js' if you vendored the file

const result = Swimlane.render(code);
if (result.ok) {
  fs.writeFileSync('diagram.svg', result.svg);
} else {
  console.error(result.errors);   // errors carry the line number
}
```

Nothing here touches the DOM, so it works as-is in build scripts and static site generators.

## Writing `.swim`

The first line is `swimlane`. Anything from `#` to the end of a line is a comment.

| Line | Meaning |
|---|---|
| `title "Order flow"` | Title of the diagram (optional) |
| `direction TB` | Flow direction: `TB` (vertical) or `LR` (horizontal). `TB` by default |
| `lane sales "Sales" color=#FFF1E0` | A lane (who does it). `color=` is optional |
| `lane sales "Sales" #FFF1E0` | The same, in the older form without `color=` |
| `phase p1 "Intake"` | A phase (when it happens). Leave phases out for a lane-only diagram |
| `node n1 "Send a quote" lane=sales phase=p1` | A node. `lane` and `phase` decide where it sits |
| `n1 -> n2 "label"` | A link (solid). The label is optional |
| `n1 --> n2` | A link (dashed) |
| `n1 => n2` | A link (thick solid) |
| `n1 ==> n2` | A link (thick dashed) |

One line means solid, two mean dashed; `=` makes it thick. Spaces around the arrow are optional
(`n1-->n2` reads the same). A line may join only two nodes, so `n1 -> n2 -> n3` is an error.

> **Different from Mermaid.** In Mermaid flowcharts `-->` is solid and `==>` is thick solid.
> swimlane-diagram follows the rule above (one line solid, two lines dashed), so both mean the
> opposite of what they mean in Mermaid. These are different formats, and we are not reconciling them.

Attributes a node can take:

| Attribute | Values |
|---|---|
| `lane=` / `phase=` | Lane id / phase id |
| `shape=` | `process` (default, rectangle) / `start` / `end` (rounded) / `decision` (diamond) / `io` (parallelogram) / `startdot` (●) / `enddot` (◉) |
| `color=` | A color. Fill of the node |

Attributes a link can take:

| Attribute | Values |
|---|---|
| `color=` | A color. The line and its arrowhead, and the label box border. `#42506B` by default |

### Writing colors

`color=` takes one of three forms, the same for lanes, nodes and links.

| Form | Example |
|---|---|
| Hex | `#F60` / `#FF6600` / `#FF6600CC` (3, 4, 6 or 8 digits) |
| Name | `tomato` / `rebeccapurple` (the 147 CSS color names plus `transparent`; case does not matter) |
| Function | `rgb(255,102,0)` / `hsl(24,100%,50%)` — write them **without spaces** |

Anything else is an error, reported with its line number.

**`color=` is the form to use.** A lane also reads the older one with a `#` hex at the end
(`lane sales "Sales" #FFF1E0`), kept for compatibility — and **that form reads hex only**.
`lane sales "Sales" red`, without `color=`, is not read as a color. Use `color=` for names.

`generate()` (the GUI editor) writes the `color=` form. Only a lane that was read in the older form
is written back in that form, so existing `.swim` files are left alone.
A lane's `color=#FFF1E0` also reads as a color on versions before 1.5.0 (color names need 1.5.0).

Values are read as whitespace-separated tokens, so a value itself cannot contain a space.

## API

```js
Swimlane.render(code)            // → { ok, svg, errors }
Swimlane.renderTo(target, code)  // draws into a selector or element → { ok, svg, errors }
```

When you want finer control:

| Name | What it does |
|---|---|
| `parse(code)` | Parses `.swim` and returns `{ state, errors }` |
| `generate(state)` | Builds `.swim` back from a state (for GUI editors) |
| `computeLayout(state)` | Computes coordinates only; draws nothing |
| `drawSvg(state, layout)` | Produces the SVG string from a computed layout |
| `SHAPES` / `LINK_STYLES` | The available shapes and line styles |
| `LINK_COLOR` | The default line color (`#42506B`) |
| `VERSION` | Engine version |

Layout (`computeLayout`) and drawing (`drawSvg`) are separate, so you can replace the placement
logic alone and keep the rest.

## About the SVG it produces

- No external CSS and no web fonts. Colors and typefaces are written into the SVG as attributes, so
  it looks the same when loaded with `<img>` or converted to an image.
- With two or more phases, **every other band is nudged very slightly darker** (black at 2.5%),
  so you do not have to count bands to tell which phase you are looking at — the phase names
  only appear in the edge column. It is an overlay rather than a computed shade, so lanes
  given a color name or `rgb()` are nudged by just as much.
- A white rectangle sits under the diagram, so the background is never transparent.
- Nothing external is referenced, so a `<canvas>` stays untainted when you turn it into a PNG.
- Shapes are a fixed size, so a node name that does not fit in three lines is cut with a trailing `…`
  (about 48 characters, 36 for a diamond). The full text is kept in a `<title>`, so **hovering shows
  it all**. That works when the SVG is written straight into the page (`renderTo` and friends); a
  browser shows no tooltip for `<img src="...svg">`, so inline the SVG when the full text matters.

## Related

| | |
|---|---|
| [Swimlane GUI Studio](https://tossie85.site/tools/swimlane-gui-studio.html) | A GUI editor in the browser. Build a diagram from forms and export `.swim` |
| [Swimlane GUI Studio (VS Code)](https://marketplace.visualstudio.com/items?itemName=tossie85.swimlane-gui-studio) | The same tool inside VS Code |
| [Swimlane Diagram Preview (VS Code)](https://marketplace.visualstudio.com/items?itemName=tossie85.swimlane-diagram-preview) | Renders ` ```swimlane ` blocks in the built-in Markdown preview |

## Development

```
npm test
```

165 checks run. They cover which side of a node a line leaves from and enters (out on the right and
bottom, in on the left and top), headers fitting inside their bands, phase bands keeping their
inner padding, labels never being crossed by
another line, crossings being distinguishable from merges — **properties that decide whether a
diagram can be read at a glance**. The example above (`examples/order.swim` and this English
version) goes through the same checks.

```
npm run example
```

Redraws the README figures (`docs/example.svg` and `docs/example.en.svg`) from `examples/`.
When the example changes, run this instead of editing the SVG by hand. The same diagram also
appears in the two VS Code extensions, where it ships as `docs/example*.png` — the Marketplace
does not accept SVG images.

## License

[MIT](LICENSE)
