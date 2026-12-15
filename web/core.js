"use strict";
const Fork = (() => {
  const size = (run) => run.end - run.start + 1;
  // Pixel center indices, top left origin. Reject columns with a third stroke.
  function scan(rgba, w, h, threshold = 144) {
    if (
      w < 2 ||
      h < 2 ||
      rgba.length !== 4 * w * h ||
      !Number.isInteger(threshold) ||
      threshold < 1 ||
      threshold > 254
    )
      throw Error("图像尺寸或阈值无效。");
    const columns = [];
    for (let x = 0; x < w; x++) {
      const ys = [];
      let sum = 0,
        weight = 0;
      for (let y = 0; y <= h; y++) {
        const k = 4 * (w * y + x);
        const dark =
          y === h
            ? 0
            : ((255 - (0.2126 * rgba[k] + 0.7152 * rgba[k + 1] + 0.0722 * rgba[k + 2])) * rgba[k + 3]) /
              255;
        if (dark >= 255 - threshold) {
          sum += dark * y;
          weight += dark;
        } else if (weight) {
          ys.push(sum / weight);
          weight = sum = 0;
        }
      }
      columns.push(ys.length === 2 ? ys : null);
    }
    return columns;
  }
  function split(columns, min = 4) {
    const runs = [];
    let i = 0;
    while (i < columns.length) {
      if (!columns[i]) {
        i++;
        continue;
      }
      const start = i;
      while (
        ++i < columns.length &&
        columns[i] &&
        Math.max(...columns[i].map((v, k) => Math.abs(v - columns[i - 1][k]))) <= 8
      ) {}
      if (i - start >= min) runs.push({ start, end: i - 1 });
    }
    if (runs.length > 180) throw Error("可见区段超过 180 段。请调整阈值或裁掉背景杂线。");
    if (!runs.length) throw Error("没有找到两条可分开的曲线。请调节阈值或裁掉坐标轴。");
    return runs;
  }
  function tangent(columns, run, right, k) {
    const n = Math.min(11, size(run));
    const mid = (n - 1) / 2;
    let cross = 0,
      square = 0,
      mean = 0;
    for (let i = 0; i < n; i++) {
      const y = columns[(right ? run.end - n + 1 : run.start) + i][k];
      cross += (i - mid) * y;
      square += (i - mid) ** 2;
      mean += y / n;
    }
    const slope = cross / square;
    return [mean + (right ? mid : -mid) * slope, slope];
  }
  function links(columns, runs) {
    return runs.slice(1).map((b, i) => {
      const a = runs[i],
        d = b.start - a.end;
      return [0, 1].map((flip) => {
        let loss = 0;
        for (const k of [0, 1]) {
          const [y, u] = tangent(columns, a, true, k),
            [z, v] = tangent(columns, b, false, k ^ flip);
          loss += Math.abs(y + d * u - z) + Math.abs(z - d * v - y);
        }
        // Integer tenths of a score unit. Long extrapolations carry less weight.
        return Math.round((10 * loss) / (4 * (1 + (d - 1) / 12)));
      });
    });
  }
  function solve(edges, pins) {
    const n = edges.length + 1;
    const f = [],
      b = [],
      cost = [],
      labels = Array(n);
    const advance = (a, e) => [Math.min(a[0] + e[0], a[1] + e[1]), Math.min(a[0] + e[1], a[1] + e[0])];
    const lock = (v, i) => {
      if (pins[i] === 0 || pins[i] === 1) v[1 - pins[i]] = Infinity;
      return v;
    };
    for (let i = 0; i < n; i++) f.push(lock(i ? advance(f[i - 1], edges[i - 1]) : [0, 0], i));
    for (let i = n - 1; i >= 0; i--) {
      b[i] = lock(i === n - 1 ? [0, 0] : advance(b[i + 1], edges[i]), i);
      cost[i] = [f[i][0] + b[i][0], f[i][1] + b[i][1]];
      const e = i === n - 1 ? [0, 0] : edges[i];
      const x = labels[i + 1] || 0;
      labels[i] = +(f[i][1] + e[x ^ 1] < f[i][0] + e[x]);
    }
    return { best: Math.min(...f[n - 1]), cost, labels };
  }
  const undecided = (q, bound) => q[0] <= bound && q[1] <= bound;
  function audit(runs, edges, choices = {}, budget = 40) {
    if (!Number.isInteger(budget) || budget < 0) throw Error("误差预算无效。");
    const n = runs.length,
      pins = { ...choices, 0: 0 };
    const baseline = solve(edges, { 0: 0 }).best;
    const now = solve(edges, pins),
      bound = Math.max(baseline + budget, now.best);
    const ambiguity = (s) => s.cost.reduce((v, q, i) => v + (undecided(q, bound) ? size(runs[i]) : 0), 0);
    const width = ambiguity(now),
      uncertain = now.cost.map((q) => undecided(q, bound));
    let next = null;
    // Restrict exactly the same feasible set by each answer. Measure remaining
    // ambiguity in readable columns, not in the number of disconnected runs.
    for (let i = 1; i < n; i++)
      if (uncertain[i]) {
        const after = [0, 1].map((k) => ambiguity(solve(edges, { ...pins, [i]: k })));
        const worst = Math.max(...after),
          total = after[0] + after[1];
        if (!next || worst < next.worst || (worst === next.worst && total < next.total))
          next = { i, worst, total, after };
      }
    return { ...now, baseline, bound, pins, uncertain, width, next };
  }
  function rows(columns, runs, report, h, axes) {
    const { x0, x1, y0, y1 } = axes;
    if (![x0, x1, y0, y1].every((a) => Number.isFinite(a) && Math.abs(a) < 1e30) || x0 === x1 || y0 === y1)
      throw Error("请填写不同且有效的坐标端点。");
    const scale = (v) => y1 + ((y0 - y1) * v) / (h - 1);
    let i = 0;
    return columns.map((ys, x) => {
      const X = x0 + ((x1 - x0) * x) / (columns.length - 1);
      while (i < runs.length && runs[i].end < x) i++;
      if (i === runs.length || x < runs[i].start) return [X, "", "", "gap", "", "", ""];
      const k = report.labels[i];
      const a = scale(ys[k]),
        b = scale(ys[1 - k]);
      const status =
        i === 0 ? "anchor" : i in report.pins ? "pinned" : report.uncertain[i] ? "ambiguous" : "single";
      return [
        X,
        a,
        b,
        status,
        report.uncertain[i] ? b : "",
        i + 1,
        Number.isFinite(report.cost[i][1 - k]) ? (report.cost[i][1 - k] - report.best) / 10 : "",
      ];
    });
  }
  function csv(table) {
    return (
      [
        "x,a_candidate,b_candidate,status,a_alternative,run,extra_cost_to_swap",
        ...table.map((q) =>
          q.map((v) => (typeof v === "number" ? Number(v.toPrecision(11)) : v)).join(","),
        ),
      ].join("\r\n") + "\r\n"
    );
  }
  return { size, scan, split, tangent, links, solve, audit, rows, csv };
})();
if (typeof module !== "undefined") module.exports = Fork;
