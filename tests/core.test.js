const { test } = require("node:test"),
  assert = require("node:assert/strict");
const f = require("../web/core");
let seed = 2709;
function rnd(n) {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return Math.floor((seed * n) / 2 ** 32);
}
test("2-run requirement, alpha compositing, minimum length and vertical jumps", () => {
  const w = 18,
    h = 32,
    a = new Uint8Array(w * h * 4);
  for (let x = 0; x < w; x++) {
    const ink = [1, 2, 10];
    if (x === 4) ink.push(18);
    if (x === 9) ink.pop();
    if (x >= 14) ink[2] = 24;
    for (const y of ink) a[(y * w + x) * 4 + 3] = 255;
  }
  const cols = f.scan(a, w, h);
  assert.deepEqual(cols[0], [1.5, 10]);
  assert.equal(cols[4], null);
  assert.deepEqual(f.split(cols), [
    { start: 0, end: 3 },
    { start: 5, end: 8 },
    { start: 10, end: 13 },
    { start: 14, end: 17 },
  ]);
  assert.throws(() => f.split(Array(7).fill(null)));
});
test("Analytic crossing, reversed axes, no interpolation over the gap", () => {
  const c = Array.from({ length: 15 }, (_, i) => (i === 7 ? null : [i, 14 - i].sort((a, b) => a - b)));
  const r = f.split(c),
    e = f.links(c, r),
    q = f.audit(r, e, {}, 0);
  assert.equal(e[0][1], 0);
  assert.deepEqual(q.labels, [0, 1]);
  const axes = { x0: 18, x1: 4, y0: 14, y1: 0 };
  const rows = f.rows(c, r, q, 15, axes);
  assert.deepEqual(rows[7], [11, "", "", "gap", "", "", ""]);
  assert.equal(rows[14][1], 14);
  assert.equal(rows[14][2], 0);
  assert.throws(() => f.rows(c, r, q, 15, { ...axes, x0: 4 }));
});
test("Identical local observations allow multiple global histories", () => {
  const r = [
    { start: 0, end: 5 },
    { start: 7, end: 16 },
    { start: 18, end: 30 },
  ];
  const q = f.audit(
    r,
    [
      [10, 10],
      [0, 6],
    ],
    {},
    1,
  );
  assert.equal(q.next.worst, 0);
  assert.equal(q.width, 23);
  assert.deepEqual(q.uncertain, [false, true, true]);
  const pinned = f.audit(
    r,
    [
      [10, 10],
      [0, 6],
    ],
    { 1: 1, 2: 0 },
    1,
  );
  assert.equal(pinned.bound, 16);
  assert.equal(pinned.width, 0);
});
test("All assignments independently checked for the optimum, ambiguity and minimax choice", () => {
  let count = 0;
  for (let t = 0; t < 520; t++) {
    const n = 2 + rnd(9);
    const r = Array.from({ length: n }, (_, i) => ({ start: i * 40, end: i * 40 + 3 + rnd(28) }));
    const edges = r.slice(1).map(() => [rnd(100), rnd(100)]);
    const pins = { 0: 0 };
    for (let i = 1; i < n; i++) if (!rnd(5)) pins[i] = rnd(2);
    const budget = rnd(120),
      score = (bits) => edges.reduce((sum, e, i) => sum + e[bits[i] ^ bits[i + 1]], 0);
    const all = [];
    for (let m = 0; m < 2 ** (n - 1); m++) {
      const bits = r.map((_, i) => (i ? (m >> (i - 1)) & 1 : 0));
      all.push({ bits, v: score(bits) });
      count++;
    }
    const best = (a) => a.reduce((x, s) => Math.min(x, s.v), Infinity);
    const allowed = all.filter((s) => Object.entries(pins).every(([i, k]) => s.bits[i] === k));
    const bound = Math.max(best(all) + budget, best(allowed)),
      live = allowed.filter((s) => s.v <= bound);
    const out = f.audit(r, edges, pins, budget);
    assert.equal(out.best, best(allowed));
    assert.equal(out.bound, bound);
    assert.equal(score(out.labels), out.best);
    assert.ok(allowed.some((s) => s.bits.every((k, i) => out.labels[i] === k)));
    function uncertain(arr, i) {
      return arr.some((s) => s.bits[i] !== arr[0].bits[i]);
    }
    function width(arr) {
      return r.reduce((sum, q, i) => sum + (uncertain(arr, i) ? f.size(q) : 0), 0);
    }
    assert.equal(out.width, width(live));
    const options = [];
    for (let i = 0; i < n; i++) {
      assert.deepEqual(
        out.cost[i],
        [0, 1].map((k) => best(allowed.filter((s) => s.bits[i] === k))),
      );
      assert.equal(out.uncertain[i], uncertain(live, i));
      if (out.uncertain[i]) {
        const after = [0, 1].map((k) => width(live.filter((s) => s.bits[i] === k)));
        options.push({ i, after, worst: Math.max(...after), total: after[0] + after[1] });
      }
    }
    options.sort((a, b) => a.worst - b.worst || a.total - b.total || a.i - b.i);
    assert.deepEqual(out.next, options[0] || null);
  }
  console.log("Assignments visited", count);
});
