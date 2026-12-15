"use strict";
const $ = (id) => document.getElementById(id);
const set = (id, v) => ($(id).textContent = v);
const num = (i) => String(i + 1).padStart(2, "0");
const fmt = (t) => String(Number(t.toPrecision(4)));
let w,
  h,
  cols,
  runs,
  edges,
  report,
  pins = {},
  active = 0,
  raw = false,
  box,
  imported = null,
  region,
  table = null;
function sample() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 380;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.lineWidth = 3.6;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#182022";
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    for (let x = 0; x < c.width; x++) {
      const t = x / (c.width - 1),
        z = t * Math.PI * 2;
      const center = 186 - 41 * Math.sin(1.45 * z - 0.18) + 14 * Math.sin(5 * z + 0.5);
      const delta = 91 * Math.cos(3.45 * z - 0.58) + 18 * Math.sin(6 * z + 0.79) + 7;
      ctx.lineTo(x + 0.5, center + sign * delta + 0.5);
    }
    ctx.stroke();
  }
  ctx.clearRect(334, 0, 29, c.height);
  ctx.clearRect(713, 0, 28, c.height);
  return c;
}
function load(c, name, area, values) {
  const a = $("source");
  box = area;
  a.width = w = box.w;
  a.height = h = box.h;
  const ctx = a.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(c, -area.x, -area.y);
  $("view").width = 2048;
  $("view").height = 800;
  set("name", name);
  set("dimensions", `${w} × ${h} px`);
  for (const [i, key] of ["x0", "x1", "y0", "y1"].entries()) $(key).value = values[i];
  $("threshold").value = 144;
  $("budget").value = 100;
  raw = false;
  extract();
}
function demo() {
  const c = sample();
  load(c, "Signal-01.png", { x: 0, y: 0, w: c.width, h: c.height }, [0, 60, 0, 100]);
}
function axes() {
  return Object.fromEntries(["x0", "x1", "y0", "y1"].map((k) => [k, $(k).valueAsNumber]));
}
function ticks(id, a, b, vertical) {
  const n = vertical ? 4 : 6;
  $(id).replaceChildren(
    ...Array.from({ length: n + 1 }, (_, i) => {
      const s = document.createElement("span");
      s.style[vertical ? "top" : "left"] = (100 * i) / n + "%";
      s.textContent = Number.isFinite(a + b) ? fmt(a + ((b - a) * i) / n) : "–";
      return s;
    }),
  );
}
function extract() {
  pins = {};
  set("th", $("threshold").value);
  set("notice", "");
  const a = $("source").getContext("2d");
  cols = Fork.scan(a.getImageData(0, 0, w, h).data, w, h, +$("threshold").value);
  try {
    runs = Fork.split(cols);
  } catch (e) {
    runs = [];
    report = null;
    table = null;
    set("notice", e.message);
  }
  edges = Fork.links(cols, runs);
  $("selected").replaceChildren(...runs.map((r, i) => new Option("区段 " + num(i), i)));
  refresh(true);
}
function refresh(recommend = false) {
  set("tol", (+$("budget").value / 10).toFixed(1));
  if (runs.length) {
    report = Fork.audit(runs, edges, pins, +$("budget").value);
    if (recommend) active = report.next?.i ?? Math.min(1, runs.length - 1);
    set("notice", "");
    try {
      table = Fork.rows(cols, runs, report, h, axes());
    } catch (e) {
      table = null;
      set("notice", e.message);
    }
  }
  const n = runs.reduce((s, r) => s + Fork.size(r), 0);
  set("readable", n);
  set("uncertain", report?.width ?? 0);
  set("gaps", w - n);
  set("count", runs.length);
  set("score", report ? (report.best / 10).toFixed(1) : "—");
  set(
    "ceiling",
    report
      ? (report.bound / 10).toFixed(1) + (report.bound > report.baseline + +$("budget").value ? " ↑" : "")
      : "—",
  );
  const q = report?.next;
  set("focus", q ? "#" + num(q.i) : "—");
  set(
    "suggest",
    q
      ? `确认该段的 A 在哪侧，待核对列将从 ${report.width} 降至最多 ${q.worst}。`
      : report
        ? "当前预算下每段只有一种归属。仍可对照原始记录修正。"
        : "请先检查裁剪范围和灰度阈值。",
  );
  $("csv").disabled = $("report").disabled = !table;
  $("focus").disabled = !q;
  const { x0, x1, y0, y1 } = axes();
  ticks("xs", x0, x1, false);
  ticks("ys", y1, y0, true);
  $("segments").replaceChildren(
    ...runs.map((r, i) => {
      const b = document.createElement("button");
      b.textContent = num(i);
      b.onclick = () => select(i);
      b.setAttribute("aria-label", "区段 " + num(i));
      b.className = report.uncertain[i] ? "unknown" : i in report.pins ? "pinned" : "";
      return b;
    }),
  );
  select(active);
}
function poly(ctx, r, k, X, Y, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = r.start; i <= r.end; i++) ctx.lineTo(X(i), Y(cols[i][k]));
  ctx.stroke();
}
function draw() {
  const c = $("view"),
    ctx = c.getContext("2d"),
    W = c.width,
    H = c.height;
  ctx.clearRect(0, 0, W, H);
  const overlay = !raw && report;
  $("source").style.opacity = overlay ? ".24" : "1";
  $("raw").setAttribute("aria-pressed", raw);
  $("trace").setAttribute("aria-pressed", !raw);
  if (!overlay) return;
  const X = (x) => (W * (x + 0.5)) / w,
    Y = (y) => (H * (y + 0.5)) / h;
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, "#ffe8a56e");
  gradient.addColorStop(1, "#fff0ca37");
  for (const [i, r] of runs.entries()) {
    if (i === active || report.uncertain[i]) {
      ctx.fillStyle = i === active ? "#a5dec365" : gradient;
      ctx.fillRect(X(r.start - 0.5), 0, (W * Fork.size(r)) / w, H);
    }
  }
  ctx.strokeStyle = "#25463b27";
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo((i * W) / 6, 0);
    ctx.lineTo((i * W) / 6, H);
    ctx.stroke();
  }
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (i * H) / 4);
    ctx.lineTo(W, (i * H) / 4);
    ctx.stroke();
  }
  for (const [i, r] of runs.entries()) {
    if (i === active) {
      ctx.strokeStyle = "#15634e";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 7]);
      ctx.strokeRect(X(r.start - 0.5), 0, (W * Fork.size(r)) / w, H);
      ctx.setLineDash([]);
    }
    for (const k of [0, 1])
      poly(ctx, r, k, X, Y, k === report.labels[i] ? "#006453" : "#e76b2f", i === active ? 10 : 7);
  }
}
function select(i) {
  active = i;
  $("tip").hidden = true;
  $("selected").value = i;
  $("clear").disabled = !(i in pins);
  $("all").disabled = !Object.keys(pins).length;
  $("top").disabled = $("bottom").disabled = !report || i === 0;
  $("selected").disabled = !report;
  for (const [j, b] of Array.from($("segments").children).entries())
    b.setAttribute("aria-pressed", i === j);
  const nav = $("segments"),
    button = nav.children[i];
  if (button)
    nav.scrollLeft =
      button.offsetLeft - nav.firstChild.offsetLeft + button.offsetWidth / 2 - nav.clientWidth / 2;
  draw();
  const c = $("detail"),
    ctx = c.getContext("2d");
  c.width = 600;
  c.height = 280;
  ctx.clearRect(0, 0, c.width, c.height);
  if (!report) {
    for (const k of ["evidence", "topLine", "bottomLine", "state"]) set(k, "");
    return;
  }
  const r = runs[i],
    k = report.labels[i],
    score = report.cost[i][1 - k];
  set("state", i === 0 ? "起始约定" : i in pins ? "已标注" : report.uncertain[i] ? "待核对" : "单一候选");
  for (const [n, id] of ["top", "bottom"].entries())
    $(id).setAttribute("aria-pressed", report.pins[i] === n);
  const local = cols.slice(r.start, r.end + 1).flat(),
    low = Math.min(...local),
    high = Math.max(...local);
  const X = (x) => 44 + ((x - r.start) / (r.end - r.start)) * 512,
    Y = (y) => 32 + ((y - low) / (high - low)) * 216;
  for (const n of [0, 1]) {
    const color = n === k ? "#006453" : "#d95c20";
    poly(ctx, r, n, X, Y, color, 7);
    ctx.fillStyle = color;
    ctx.font = "bold 28px Georgia";
    const mid = (Y(cols[r.start][0]) + Y(cols[r.start][1])) / 2;
    const y = Y(cols[r.start][n]);
    ctx.fillText(n === k ? "A" : "B", 11, 9 + (n ? Math.max(y, mid + 18) : Math.min(y, mid - 18)));
  }
  const span = table ? `x = ${fmt(table[r.start][0])} … ${fmt(table[r.end][0])}` : `${Fork.size(r)} 列`;
  set("topLine", span);
  set("bottomLine", k ? "A 在下" : "A 在上");
  set(
    "evidence",
    i === 0
      ? "起始段上方定义为 A。"
      : i in pins
        ? "本段按人工核对结果固定。"
        : `交换本段归属，最小总分增加 ${((score - report.best) / 10).toFixed(1)}。`,
  );
}
$("selected").onchange = (e) => select(+e.target.value);
$("focus").onclick = () => select(report.next.i);
$("raw").onclick = () => {
  raw = true;
  draw();
};
$("trace").onclick = () => {
  raw = false;
  draw();
};
$("top").onclick = () => {
  pins[active] = 0;
  refresh();
};
$("bottom").onclick = () => {
  pins[active] = 1;
  refresh();
};
$("clear").onclick = () => {
  delete pins[active];
  refresh();
};
$("all").onclick = () => {
  pins = {};
  refresh(true);
};
$("budget").oninput = () => refresh();
$("threshold").oninput = extract;
for (const k of ["x0", "x1", "y0", "y1"]) $(k).oninput = () => refresh();
$("demo").onclick = demo;
function col(e) {
  const b = $("view").getBoundingClientRect();
  return Math.min(w - 1, Math.max(0, Math.floor((w * (e.clientX - b.left)) / b.width)));
}
$("view").onclick = (e) => {
  const x = col(e),
    i = runs.findIndex((r) => r.start <= x && x <= r.end);
  if (i >= 0) select(i);
};
$("view").onpointermove = (e) => {
  if (!table) return;
  const x = col(e),
    [t, a, b, status] = table[x],
    tip = $("tip");
  tip.hidden = false;
  tip.style.top = "8px";
  tip.style.left = x < w / 2 ? "auto" : "8px";
  tip.style.right = x < w / 2 ? "8px" : "auto";
  tip.textContent =
    `x  ${fmt(t)}\n` +
    (status === "gap" ? "留空" : `A  ${fmt(a)}\nB  ${fmt(b)}` + (status === "ambiguous" ? "\n待核对" : ""));
};
$("view").onpointerleave = () => ($("tip").hidden = true);
function save(data, type, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$("csv").onclick = () => save(Fork.csv(table), "text/csv", "TraceFork.csv");
$("report").onclick = () =>
  save(
    JSON.stringify(
      {
        version: 1,
        crop: box,
        axes: axes(),
        threshold: +$("threshold").value,
        budgetTenths: +$("budget").value,
        runs,
        edges,
        report,
      },
      null,
      2,
    ),
    "application/json",
    "TraceFork.json",
  );
const crop = $("cropArea");
function renderCrop() {
  const { x, y, w, h } = region;
  const ctx = crop.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, crop.width, crop.height);
  ctx.drawImage(imported, 0, 0);
  ctx.fillStyle = "#032d2770";
  ctx.beginPath();
  ctx.rect(0, 0, crop.width, crop.height);
  ctx.rect(x, y, w, h);
  ctx.fill("evenodd");
  ctx.strokeStyle = "#e87424";
  ctx.lineWidth = Math.max(1, crop.width / 480);
  ctx.strokeRect(x, y, w, h);
  set("region", `${x}, ${y}　${w}×${h}`);
  $("use").disabled = w < 8 || h < 4;
}
function full() {
  region = { x: 0, y: 0, w: crop.width, h: crop.height };
  renderCrop();
}
let start = null,
  filename;
function point(e) {
  const b = crop.getBoundingClientRect();
  return [
    Math.min(crop.width - 1, Math.max(0, Math.floor(((e.clientX - b.left) * crop.width) / b.width))),
    Math.min(crop.height - 1, Math.max(0, Math.floor(((e.clientY - b.top) * crop.height) / b.height))),
  ];
}
crop.onpointerdown = (e) => {
  crop.setPointerCapture(e.pointerId);
  start = point(e);
};
crop.onpointermove = (e) => {
  if (!start) return;
  const [x, y] = point(e),
    [a, b] = start;
  region = { x: Math.min(x, a), y: Math.min(y, b), w: Math.abs(x - a) + 1, h: Math.abs(y - b) + 1 };
  renderCrop();
};
crop.onpointerup = crop.onpointercancel = () => {
  start = null;
};
$("open").onclick = () => $("file").click();
$("cancel").onclick = () => $("crop").close();
$("crop").onclose = () => {
  imported?.close();
  imported = null;
  start = null;
};
$("full").onclick = full;
$("use").onclick = () => {
  load(imported, filename, region, [0, region.w - 1, 0, region.h - 1]);
  $("crop").close();
};
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const info = new DataView(await f.slice(0, 24).arrayBuffer());
    if (
      f.size > 20 * 1024 ** 2 ||
      info.byteLength < 24 ||
      info.getUint32(0) !== 0x89504e47 ||
      info.getUint32(4) !== 0x0d0a1a0a ||
      info.getUint32(12) !== 0x49484452 ||
      Math.max(info.getUint32(16), info.getUint32(20)) > 4096
    )
      throw Error("请选择 20 MiB 以内且每边不超过 4096 像素的 PNG。");
    imported = await createImageBitmap(f);
    filename = f.name;
    crop.width = imported.width;
    crop.height = imported.height;
    full();
    $("crop").showModal();
  } catch (e) {
    set("notice", e.message);
  }
};
demo();
