# TraceFork

**Which curve is A after an overlap?** Digitize two dark traces on a light background, keep alternate assignments visible and choose the next stretch to check against your notes.

[Download TraceFork.html](https://github.com/wangjiajie265-svg/TraceFork/releases/download/v0.1.0/TraceFork.html) · [Mobile UI](docs/mobile.png) · [Core](web/core.js)

![Two inferred curves, missing data and a targeted identity question](docs/preview.png)

## 试用

在浏览器打开离线 HTML。示例图中两条黑色曲线多次相交，还有两块空白。第一个可辨认区段上方的曲线规定为 A。点击「原图」核对墨迹，再选择区段标注 A 位于上方还是下方。右侧会根据当前条件更新下一条建议。没有原始资料就可以保留歧义，导出候选值。

用自己的 PNG 时拖框去掉坐标轴、文字、图例和黑边。标定 X 左右、Y 下上对应的像素中心数值，再下载 CSV 和核对记录。灰度阈值会改变分段并清除标注。预算只影响哪些解释需要保留。标注与较低预算冲突时，页面会用 ↑ 标出提高后的上限。

## Where it fits

[Plot Digitizer's tracing workflow](https://shashwotpaudel.github.io/plotdigitizer/workflows.html) describes following a stroke and handling overlaps. TraceFork focuses on paired identities. It treats a reading as a choice among complete connections through the figure. It can show which stretches admit both identities and pick a question that minimizes the worst remaining number of ambiguous columns.

In the bundled demo on Edge, a budget of 10 leaves 837 readable columns with two possible assignments. Confirming run 06 leaves either 30 or 394 columns depending on the answer. The recommendation is useful when you can actually check an external label, notebook or source figure.

### Model

1. Composite over white. Find contiguous vertical runs of pixels below the intensity threshold. Only columns with two runs qualify. Use their darkness-weighted centers. Split on missing evidence or a center jump greater than eight pixels, then discard fragments shorter than four columns.
2. Each remaining horizontal stretch has a binary state. Zero means A is the upper trace. The first state is fixed to zero. Regress a straight line on up to eleven samples at each endpoint. For each possible pairing of neighboring stretches, extrapolate both ways across distance d between endpoint columns. Average the four absolute residuals, divide by 1 + (d−1)/12 to discount long extrapolations and round to tenths. This is a geometric heuristic.
3. Compute forward and backward minimum scores on the two-state chain. Adding the scores conditioned on either state gives the minimum total under that choice. Backtrack one optimum. A state's eligibility is decided by a fixed ceiling equal to the initial optimum plus the user budget, raised if necessary to the optimum subject to manual labels. Both states eligible means ambiguous.
4. For each ambiguous stretch, test each possible answer. Both tests keep the current ceiling. Count all columns still ambiguous under that answer. Minimize the larger count, breaking ties by their sum and then leftmost position. The recommendation is optimal for this **single-question** criterion. A full review may need several questions. Runtime for the recommendation is quadratic in the number of stretches.

### Exports and limits

* PNG up to 20 MiB and 4096 pixels per axis, up to 180 stretches. Two solid, single-valued traces and linear axes. Crop first. The graph is scaled to fit its display. Calculations use the original cropped pixels.
* CSV has one row per horizontal pixel center. Status is anchor, pinned, single, ambiguous or gap. The two candidate columns form one complete connection. A's alternative equals B's candidate for ambiguous rows. Alternatives at different positions can be mutually incompatible. Gaps have no inferred Y values. Swap costs are relative to the best currently allowed solution with manual assignments in force.
* JSON records the crop, calibration, spans, two edge costs per transition, pins, score bounds and recommendation. Pixel indices start at zero and span endpoints are inclusive. Scores in JSON are integer tenths. A forbidden state has null cost. Files stay in the browser.
* A crossing hidden between sample columns, a vertical grid line, a third series or a drop-out that leaves a label looking like a second trace can defeat the model. Two lines touching and turning back can yield the very same raster as a crossing. A single eligible path only describes the model. Verify with independent evidence before using the readings.

## Tests

```sh
python build.py
node --test tests/core.test.js
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

The seeded test enumerates 58,754 assignments across 520 small cases and checks the full conditional scores, ambiguity and minimax recommendation independently. Browser tests exercise cropping, both downloads, manual labels and layout at five widths offline.

Optional end-to-end benchmark on analytic curves drawn independently with Matplotlib

```sh
python -m pip install matplotlib
python tools/plots.py build/signals
python tools/evaluate.py build/signals
```

One Edge run with 12 synthetic charts gave 10,824 columns. 404 were left blank. On the remaining 10,420, the lowest-scoring path had zero identity inversions. Mean absolute error across both traces was 0.0953 pixels, maximum 0.5641. These fixtures have true crossings, white backgrounds and no axes. They test a favorable regime.

| Extra score budget | 0 | 2 | 5 | 10 | 20 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ambiguous columns | 0 | 0 | 5,101 | 9,302 | 9,664 |

Decreasing the budget discards hypotheses. It does not improve the best path or supply a statistical confidence level. Edge on Windows can be selected by adding `--channel msedge` to either browser command.

MIT · Browser runtime has no third-party dependencies.
