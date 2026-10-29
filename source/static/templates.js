/* BioCanvas templates: editable starting points built from library icons and the science tools. */
const T = BC.templates = {};
const mm = (v) => v * PXMM;

// a template asks for a specific library icon by id (so it always looks the same) and falls back to a search
const PICKS = {
  ligand: "bioicons/blood-immunology-servier-antibody-ligand-1-svg", receptor: "bioicons/cell-membrane-jan-jezierski-receptor-svg",
  mouse: "bioicons/animals-ben-murrell-mouse-svg", syringe: "bioicons/human-physiology-servier-syringe-svg",
  "blood tube": "bioicons/blood-immunology-marcel-tisch-blood-sample-tube-svg", microscope: "bioicons/lab-apparatus-servier-microscope-svg",
  "mouse gray": "bioicons/animals-servier-mouse-gray-svg",
};
async function findIcon(query) {
  try {
    if (PICKS[query]) {
      const m = await fetch(`/api/library/meta?id=${encodeURIComponent(PICKS[query])}`);
      if (m.ok) { const meta = await m.json(); if (meta && meta.id) return meta; }
    }
    const r = await fetch(`/api/library/search?q=${encodeURIComponent(query)}&limit=1`).then((x) => x.json());
    return r.icons && r.icons[0];
  } catch { return null; }
}
// put an icon (or a fallback shape) centred at (x, y) mm, width w mm
async function iconAt(query, x, y, w, fallback, h = Infinity) {   // fits inside w × h mm
  const meta = await findIcon(query);
  if (meta) {
    const g = await BC.science.loadIcon(meta).catch(() => null);
    if (g) {
      const s = Math.min(mm(w) / (g.width || 1), mm(h) / (g.height || 1));
      g.set({ scaleX: s, scaleY: s, left: mm(x), top: mm(y), originX: "center", originY: "center", bcType: "icon", bcName: meta.name,
        iconId: meta.id, iconName: meta.name, iconSource: meta.source, iconLicense: meta.license, iconAuthor: meta.author });
      BC.ed.canvas.add(g); return g;
    }
  }
  const f = fallback ? fallback() : new fabric.Circle({ radius: mm(w / 2), fill: "#dfe7fd", stroke: "#5b74b8", strokeWidth: mm(0.4) });
  f.set({ left: mm(x), top: mm(y), originX: "center", originY: "center" });
  BC.ed.canvas.add(f); return f;
}
const text = (s, x, y, pt = 8, opts = {}) => {
  const t = new fabric.IText(s, { left: mm(x), top: mm(y), fontFamily: "Arial", fontSize: pt * PT, fill: opts.color || "#111",
    fontWeight: opts.bold ? "bold" : "normal", originX: opts.ox || "center", originY: opts.oy || "center", textAlign: "center", bcType: "text", bcName: s.slice(0, 30) });
  BC.ed.canvas.add(t); return t;
};
const arrow = (x1, y1, x2, y2, style = "activate", color = "#1b2b3a") => {
  const a = new fabric.BCArrow([mm(x1), mm(y1), mm(x2), mm(y2)], { stroke: color, strokeWidth: mm(0.45), arrowStyle: style, headSize: mm(2.4), bcName: "Arrow" });
  BC.ed.canvas.add(a); return a;
};
const box = (x, y, w, h, fill, label, opts = {}) => {
  const r = new fabric.Rect({ left: mm(x), top: mm(y), width: mm(w), height: mm(h), rx: mm(opts.r ?? 2.5), ry: mm(opts.r ?? 2.5), fill,
    stroke: opts.stroke || "#1b2b3a", strokeWidth: mm(opts.sw ?? 0.3), strokeUniform: true, bcType: "shape", bcName: label || "Box" });
  BC.ed.canvas.add(r);
  if (label) text(label, x + w / 2, y + h / 2, opts.pt || 8, { bold: opts.bold });
  return r;
};

T.list = [
  { id: "pathway", name: "Signaling pathway", size: [180, 120], desc: "Ligand, receptor, kinase cascade, inhibitor, nucleus and target genes." },
  { id: "timeline", name: "Experimental timeline", size: [180, 60], desc: "Days axis with treatment, sampling and analysis steps." },
  { id: "mice", name: "Mouse study design", size: [180, 100], desc: "Two genotypes, treatment vs vehicle, and the readouts." },
  { id: "cell", name: "Cell diagram", size: [140, 90], desc: "Labelled eukaryotic cell with organelles." },
  { id: "abstract", name: "Graphical abstract", size: [120, 120], desc: "Question → approach → finding, journal-square format." },
  { id: "blot", name: "Western blot layout", size: [85, 60], desc: "Lanes, bands, size markers and labels." },
  { id: "grid", name: "Multi-panel figure", size: [180, 120], desc: "Six lettered panels to drop images and plots into." },
  { id: "progeria", name: "Example: graphical abstract", size: [180, 108], desc: "Kim et al., Cell Death & Disease 2025: progerin accumulation and aortic SMC loss. Fully editable." },
];

T.build = async function (id) {
  const ed = BC.ed;
  const t = T.list.find((x) => x.id === id);
  ed.loading = true;
  try {
    ed.canvas.getObjects().filter((o) => !o.bcArtboard).forEach((o) => ed.canvas.remove(o));
    ed.setArtboard(t.size[0], t.size[1], "#ffffff");
    await T[id]();
  } finally {
    ed.loading = false;
    ed.canvas.discardActiveObject(); ed.canvas.requestRenderAll(); ed.commit(); ed.fit();
  }
};

T.pathway = async function () {
  const m = BC.science.membrane([{ x: mm(6), y: mm(32) }, { x: mm(174), y: mm(32) }]);
  BC.ed.canvas.add(m);
  text("Extracellular", 12, 12, 7, { ox: "left", color: "#555" });
  text("Cytoplasm", 12, 44, 7, { ox: "left", color: "#555" });
  await iconAt("ligand", 50, 14, 8, () => BC.science.ligand());
  text("Ligand", 60, 14, 8, { ox: "left" });
  await iconAt("receptor", 50, 31, 14, () => BC.science.receptor());
  text("Receptor", 60, 26, 8, { ox: "left" });
  box(38, 46, 24, 9, "#d0ebff", "Kinase 1");
  box(38, 64, 24, 9, "#d0ebff", "Kinase 2");
  box(38, 82, 24, 9, "#ffe8cc", "Transcription factor", { pt: 7 });
  arrow(50, 39, 50, 45.5); arrow(50, 55.5, 50, 63.5); arrow(50, 73.5, 50, 81.5);
  box(92, 58, 22, 8, "#ffe3e3", "Inhibitor", { stroke: "#c92a2a" });
  arrow(92, 62, 63, 68, "inhibit", "#c92a2a");
  const nuc = new fabric.Ellipse({ left: mm(98), top: mm(76), rx: mm(36), ry: mm(19), fill: "#e5dbff", stroke: "#7048e8", strokeWidth: mm(0.5), bcType: "shape", bcName: "Nucleus" });
  BC.ed.canvas.add(nuc);
  text("Nucleus", 168, 80, 8, { ox: "right", color: "#5f3dc4", bold: true });
  const d = BC.science.dna({ lengthMm: 46, widthMm: 7, turns: 3 }); d.set({ left: mm(110), top: mm(95) }); BC.ed.canvas.add(d);
  text("Target genes ↑", 133, 108, 8);
  arrow(62, 86.5, 109, 98);
};

T.timeline = async function () {
  const y = 34, x0 = 18, x1 = 168;
  arrow(x0 - 4, y, x1 + 6, y, "activate");
  const days = [0, 7, 14, 21, 28];
  days.forEach((d, i) => {
    const x = x0 + (i / (days.length - 1)) * (x1 - x0);
    const tick = new fabric.Line([mm(x), mm(y - 1.8), mm(x), mm(y + 1.8)], { stroke: "#1b2b3a", strokeWidth: mm(0.45), bcType: "line" });
    BC.ed.canvas.add(tick); text(`Day ${d}`, x, y + 5, 7);
  });
  const steps = [["mouse", x0, "Start"], ["syringe", x0 + 37.5, "Treatment"], ["blood tube", x0 + 75, "Blood sample"], ["microscope", x1, "Tissue analysis"]];
  for (const [q, x, label] of steps) {   // icon fitted in a 14 × 11 mm slot, label clear above it
    await iconAt(q, x, y - 10, 14, null, 11);
    text(label, x, y - 20, 8, { bold: true });
  }
  text("Daily dosing", x0 + 56, y + 12, 7, { color: "#555" });
  const bar = new fabric.Rect({ left: mm(x0 + 37.5), top: mm(y + 8.5), width: mm(37.5), height: mm(1.2), fill: "#E69F00", bcType: "shape", bcName: "Dosing period" });
  BC.ed.canvas.add(bar);
};

T.mice = async function () {
  const rows = [{ y: 28, name: "Wild-type", color: "#56B4E9" }, { y: 70, name: "Knockout", color: "#D55E00" }];
  for (const r of rows) {
    text(r.name, 14, r.y, 9, { bold: true, color: r.color, ox: "left" });
    for (let i = 0; i < 3; i++) await iconAt("mouse", 50 + i * 11, r.y, 10);
    arrow(70, r.y, 86, r.y - 9); arrow(70, r.y, 86, r.y + 9);
    box(87, r.y - 13, 26, 8, "#e6fcf5", "Treatment", { pt: 7 });
    box(87, r.y + 5, 26, 8, "#f1f3f5", "Vehicle", { pt: 7 });
  }
  arrow(115, 49, 128, 49);
  box(130, 22, 40, 10, "#fff4e6", "Histology");
  box(130, 44, 40, 10, "#fff4e6", "RNA-seq");
  box(130, 66, 40, 10, "#fff4e6", "Western blot");
  text("n = ? per group (fill in)", 90, 93, 7, { color: "#777" });
};

T.cell = async function () {
  const c = BC.science.cell({ widthMm: 82 });   // 82 × 59 mm, organelle positions below follow S.cell's layout
  c.set({ left: mm(14), top: mm(16) }); BC.ed.canvas.add(c);
  // [label, point on the organelle, label y] — ordered top to bottom so leader lines never cross
  const labels = [["Mitochondrion", 76, 32, 20], ["Nucleus", 66, 38, 33], ["Golgi apparatus", 80, 42, 46],
    ["Endoplasmic reticulum", 56, 55, 59], ["Plasma membrane", 86.4, 64.5, 72]];
  const tx = 103;
  for (const [name, x, y, ty] of labels) {
    const l = new fabric.Line([mm(x), mm(y), mm(tx - 1.5), mm(ty)], { stroke: "#495057", strokeWidth: mm(0.25), bcType: "line", bcName: `${name} leader` });
    const dot = new fabric.Circle({ left: mm(x), top: mm(y), radius: mm(0.6), fill: "#495057", originX: "center", originY: "center", bcType: "shape", bcName: `${name} pointer` });
    BC.ed.canvas.add(l, dot); text(name, tx, ty, 7, { ox: "left" });
  }
};

T.abstract = async function () {
  text("Short title of the finding", 60, 10, 11, { bold: true });
  const cols = [{ x: 6, q: "Question", icon: "question", c: "#e7f5ff" }, { x: 44, q: "Approach", icon: "mouse", c: "#fff9db" }, { x: 82, q: "Finding", icon: "cell", c: "#ebfbee" }];
  for (const col of cols) {
    box(col.x, 20, 32, 62, col.c, null, { r: 3 });
    text(col.q, col.x + 16, 26, 9, { bold: true });
    await iconAt(col.icon, col.x + 16, 48, 18);
    text("One line\nof detail", col.x + 16, 72, 7, { color: "#444" });
  }
  arrow(38.5, 51, 43.5, 51); arrow(76.5, 51, 81.5, 51);
  box(6, 90, 108, 22, "#1b2b3a", null, { r: 3, stroke: "#1b2b3a" });
  text("Key message in one sentence", 60, 101, 9, { bold: true, color: "#ffffff" });
};

T.blot = async function () {
  const lanes = 6, x0 = 17, lw = 6, gap = 2, y0 = 14;
  const names = ["Ctrl", "Ctrl", "Drug", "Drug", "KO", "KO"];
  const rows = [{ name: "Protein X", y: 18, i: [0.9, 0.85, 0.4, 0.45, 0.1, 0.12] }, { name: "p-Protein X", y: 30, i: [0.3, 0.35, 0.9, 0.85, 0.05, 0.08] }, { name: "Actin", y: 42, i: [0.8, 0.8, 0.8, 0.8, 0.8, 0.8] }];
  for (const r of rows) {
    const bg = new fabric.Rect({ left: mm(x0 - 2), top: mm(r.y - 3.5), width: mm(lanes * (lw + gap) + 1.5), height: mm(7), fill: "#f1f3f5", stroke: "#adb5bd", strokeWidth: mm(0.15), bcType: "shape", bcName: `${r.name} strip` });
    BC.ed.canvas.add(bg);
    for (let i = 0; i < lanes; i++) {
      const g = Math.round(255 * (1 - r.i[i]));
      const band = new fabric.Ellipse({ left: mm(x0 + i * (lw + gap)), top: mm(r.y - 1.1), rx: mm(lw / 2), ry: mm(1.1), fill: `rgb(${g},${g},${g})`, bcType: "shape", bcName: "Band" });
      BC.ed.canvas.add(band);
    }
    text(r.name, x0 + lanes * (lw + gap) + 2, r.y, 7, { ox: "left" });
  }
  [["100", 18], ["70", 30], ["40", 42]].forEach(([k, y]) => text(`${k} –`, x0 - 3, y, 6, { ox: "right", color: "#555" }));
  text("kDa", x0 - 7, y0 - 6, 6, { color: "#555" });
  names.forEach((n, i) => { const t = text(n, x0 + i * (lw + gap) + lw / 2, y0 - 5, 6.5); t.set({ angle: -45 }); });
};

T.grid = async function () {
  const W = 180, H = 120, cols = 3, rows = 2, m = 6, gap = 6;
  const w = (W - 2 * m - (cols - 1) * gap) / cols, h = (H - 2 * m - (rows - 1) * gap) / rows;
  let k = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = m + c * (w + gap), y = m + r * (h + gap);
    const ph = new fabric.Rect({ left: mm(x), top: mm(y), width: mm(w), height: mm(h), fill: "#f8f9fa", stroke: "#adb5bd", strokeWidth: mm(0.25), strokeDashArray: [mm(1.2), mm(0.9)], strokeUniform: true, bcType: "placeholder", bcName: `Panel ${String.fromCharCode(65 + k)}` });
    BC.ed.canvas.add(ph);
    text("Drop an image here", x + w / 2, y + h / 2, 7, { color: "#868e96" });
    const L = new fabric.Text(String.fromCharCode(65 + k), { left: mm(x + 1.5), top: mm(y + 1), fontFamily: "Arial", fontWeight: "bold", fontSize: 10 * PT, fill: "#000", bcType: "panelLetter", bcName: `Panel ${String.fromCharCode(65 + k)}` });
    BC.ed.canvas.add(L); k++;
  }
};

// ---------- example figure: graphical abstract of Kim et al., Cell Death & Disease 16, 557 (2025) ----------
// Everything is drawn from editable shapes and text (plus one library mouse), so it doubles as a worked example.
// Text with *italic*, **bold** and ^superscript^ runs, e.g. "*Lmna*^G609G/G609G^". opts.width makes a wrapping text box.
function rich(markup, x, y, pt, opts = {}) {
  let plain = "", last = 0, m;
  const runs = [], re = /(\*\*[^*]+\*\*|\*[^*]+\*|\^[^^]+\^)/g;
  while ((m = re.exec(markup))) {
    plain += markup.slice(last, m.index);
    const tok = m[0], kind = tok.startsWith("**") ? "b" : tok[0] === "*" ? "i" : "sup", inner = kind === "b" ? tok.slice(2, -2) : tok.slice(1, -1);
    runs.push([kind, plain.length, plain.length + inner.length]);
    plain += inner; last = m.index + tok.length;
  }
  plain += markup.slice(last);
  const Kind = opts.width ? fabric.Textbox : fabric.IText;
  const t = new Kind(plain, { left: mm(x), top: mm(y), fontFamily: "Arial", fontSize: pt * PT, fill: opts.color || "#1d1d1f",
    fontWeight: opts.bold ? "bold" : "normal", fontStyle: opts.italic ? "italic" : "normal", originX: opts.ox || "left", originY: opts.oy || "center",
    textAlign: opts.align || (opts.ox === "center" ? "center" : opts.ox === "right" ? "right" : "left"), lineHeight: opts.lh || 1.16,
    charSpacing: opts.spacing || 0, bcType: "text", bcName: opts.name || plain.slice(0, 40), ...(opts.width ? { width: mm(opts.width), splitByGrapheme: false } : {}) });
  if (opts.maxWidth && !runs.length) { while (t.width > mm(opts.maxWidth) && t.fontSize > 4) { t.set({ fontSize: t.fontSize - 0.2 }); t.initDimensions(); } }
  for (const [k, s, e] of runs) {
    if (k === "i") t.setSelectionStyles({ fontStyle: "italic" }, s, e);
    else if (k === "b") t.setSelectionStyles({ fontWeight: "bold" }, s, e);
    else t.setSuperscript(s, e);
  }
  if (Kind === fabric.Textbox) t.initDimensions();
  BC.ed.canvas.add(t); return t;
}

T.progeria = async function () {
  const c = BC.ed.canvas;
  const C = { ink: "#1d1d1f", grey: "#6e6e73", hair: "#d2d2d7",
    pg: "#c2255c", pgDot: "#e64980", pgBg: "#fff0f6",
    pa: "#1864ab", paDot: "#339af0", paBg: "#edf6ff",
    nuc: "#f4f1ff", nucLine: "#9775fa", chrom: "#e5dbff", nucleolus: "#d0bfff",
    far: "#f08c00", leak: "#f03e3e", akt: "#2f9e44", off: "#adb5bd", phos: "#f59f00",
    lyso: "#fff3bf", lysoLine: "#e8890c",
    adv: "#fff4e6", advLine: "#e9d3bb", fib: "#cf9a5f", media: "#ffe9e9", smc: "#ff8787", smcLine: "#e03131", smcNuc: "#5f3dc4", elastic: "#eebefa" };
  const circle = (x, y, r, o = {}) => new fabric.Circle({ left: mm(x), top: mm(y), radius: mm(r), originX: "center", originY: "center",
    fill: o.fill === undefined ? null : o.fill, stroke: o.stroke || null, strokeWidth: mm(o.sw || 0), opacity: o.opacity ?? 1 });
  const ellipse = (x, y, rx, ry, o = {}) => new fabric.Ellipse({ left: mm(x), top: mm(y), rx: mm(rx), ry: mm(ry), angle: o.angle || 0,
    originX: "center", originY: "center", fill: o.fill === undefined ? null : o.fill, stroke: o.stroke || null, strokeWidth: mm(o.sw || 0), opacity: o.opacity ?? 1 });
  const group = (parts, name, type = "shape") => { const g = new fabric.Group(parts, { bcType: type, bcName: name }); c.add(g); return g; };
  const arrowMm = (x1, y1, x2, y2, o = {}) => {
    const a = new fabric.BCArrow([mm(x1), mm(y1), mm(x2), mm(y2)], { stroke: o.color || C.ink, strokeWidth: mm(o.sw || 0.4),
      arrowStyle: o.style || "activate", headSize: mm(o.head || 1.9), bcName: o.name || "Arrow", opacity: o.opacity ?? 1 });
    c.add(a); return a;
  };
  const W = 180, lanes = [
    { key: "pg", T: 22, title: "HGPS mice", sub: "*Lmna*^G609G/G609G^", protein: "Progerin", rod: "Δ50",
      caption: "lacks 50 aa · stays farnesylated", color: C.pg, dot: C.pgDot, bg: C.pgBg, old: 21, delta: "**+62%** progerin",
      outcome: ["SMC loss", "by 12 weeks", "adventitial fibrosis"], ageNote: "accumulates" },
    { key: "pa", T: 58, title: "*Zmpste24*^−/−^ mice", sub: "no ZMPSTE24 processing", protein: "Farnesyl-prelamin A", rod: null,
      caption: "full length · stays farnesylated", color: C.pa, dot: C.paDot, bg: C.paBg, old: 11, delta: "**−19%** farnesyl-prelamin A",
      outcome: ["SMCs intact", "even at 21 weeks", null], ageNote: "stays level or falls" },
  ];

  // ----- header
  rich("The accumulation of progerin underlies the loss of aortic smooth muscle cells in HGPS", 8, 8.2, 10.5, { bold: true, maxWidth: 164, name: "Title" });
  rich("Kim PH *et al.*, *Cell Death & Disease* 16, 557 (2025)", 8, 13.4, 6.2, { color: C.grey, name: "Citation" });
  const head = (s, x) => rich(s, x, 19.2, 5.2, { bold: true, color: C.grey, spacing: 80, name: "Column header" });
  head("FARNESYLATED LAMIN", 8); head("SMC NUCLEUS IN THE AORTA", 57); head("THORACIC AORTA · CYCLIC STRETCH", 121);

  for (const L of lanes) {
    const T = L.T, light = L.key === "pg";
    // lane card
    c.add(new fabric.Rect({ left: mm(4), top: mm(T), width: mm(172), height: mm(32), rx: mm(3), ry: mm(3), fill: L.bg, bcType: "shape", bcName: `${L.title.replace(/[*^]/g, "")} lane` }));
    // ----- column 1: the mouse model and its farnesylated lamin
    await iconAt("mouse gray", 13.6, T + 6.6, 10.5, null, 7.5);
    rich(L.title, 20.6, T + 4.7, 8, { bold: true, color: L.color, name: "Model" });
    rich(L.sub, 20.6, T + 9.2, 6, { color: C.grey, name: "Genotype" });
    rich(L.protein, 8, T + 16.2, 7, { bold: true, color: L.color, name: "Protein" });
    const y = T + 21, x = 8, rod = [];
    rod.push(new fabric.Rect({ left: mm(x), top: mm(y - 0.9), width: mm(2.8), height: mm(1.8), rx: mm(0.7), ry: mm(0.7), fill: "#ffffff", stroke: L.color, strokeWidth: mm(0.25) }));
    rod.push(new fabric.Rect({ left: mm(x + 2.8), top: mm(y - 1.3), width: mm(17.4), height: mm(2.6), rx: mm(1.3), ry: mm(1.3), fill: L.color }));
    rod.push(new fabric.Line([mm(x + 20.2), mm(y), mm(x + 22.4), mm(y)], { stroke: L.color, strokeWidth: mm(0.4) }));
    rod.push(circle(x + 24.2, y, 1.8, { fill: L.color }));
    const tail = (a, b, dash) => new fabric.Line([mm(a), mm(y), mm(b), mm(y)], { stroke: L.color, strokeWidth: mm(0.45), strokeLineCap: "round", strokeDashArray: dash ? [mm(0.5), mm(0.55)] : null, opacity: dash ? 0.55 : 1 });
    if (L.rod) {   // progerin: the 50-residue internal deletion in the tail
      rod.push(tail(x + 26, x + 28.4), tail(x + 28.4, x + 31.8, true), tail(x + 31.8, x + 34.6));
      rod.push(new fabric.Rect({ left: mm(x + 28.2), top: mm(y - 1.25), width: mm(3.8), height: mm(2.5), rx: mm(0.5), ry: mm(0.5), fill: null, stroke: L.color, strokeWidth: mm(0.18), strokeDashArray: [mm(0.45), mm(0.45)], opacity: 0.8 }));
    } else rod.push(tail(x + 26, x + 34.6));
    rod.push(circle(x + 35.2, y, 0.62, { fill: L.color }));
    rod.push(new fabric.Polyline([[35.7, 0], [36.5, -1], [37.3, 0], [38.1, -1], [38.9, 0], [39.7, -1]].map(([dx, dy]) => ({ x: mm(x + dx), y: mm(y + dy) })),
      { fill: null, stroke: C.far, strokeWidth: mm(0.42), strokeLineJoin: "round", strokeLineCap: "round" }));
    group(rod, `${L.protein} (schematic)`);
    if (L.rod) rich("Δ50", x + 30.1, y - 2.6, 5, { ox: "center", bold: true, color: L.color, name: "Δ50" });
    rich("farnesyl", x + 37.7, y - 2.7, 4.8, { ox: "center", color: C.far, name: "farnesyl" });
    rich(L.caption, 8, T + 25.6, 5.5, { color: C.grey, name: "Protein caption" });

    // ----- column 2: one aortic SMC nucleus, young and old
    const nucleus = (cx, cy, dots, o = {}) => {
      const rx = 7.6, ry = 5.4, parts = [], rad = (d) => (d * Math.PI) / 180;
      const P = (t, k = 0) => [cx + Math.cos(t) * (rx - k), cy + Math.sin(t) * (ry - k)];
      const gaps = [];   // openings in the envelope line: the neck of a bleb, and a rupture
      if (o.bleb != null) {   // a bleb: a herniation of the nucleus through a weak spot in the lamina
        const a = rad(o.bleb), [bx, by] = P(a, -1.15);
        parts.push(ellipse(bx, by, 2.5, 2.0, { angle: o.bleb, fill: C.nuc, stroke: C.nucLine, sw: 0.42 }));
        parts.push(ellipse(bx + Math.cos(a) * 0.3, by + Math.sin(a) * 0.3, 1.2, 0.95, { angle: o.bleb, fill: C.chrom }));
        gaps.push([a, 0.27]);
      }
      if (o.rupture != null) gaps.push([rad(o.rupture), 0.17]);
      parts.push(ellipse(cx, cy, rx, ry, { fill: C.nuc }));
      for (const [fx, fy, sx, sy] of [[-0.38, -0.22, 0.26, 0.24], [0.22, -0.34, 0.22, 0.2], [0.34, 0.24, 0.24, 0.22], [-0.22, 0.32, 0.2, 0.2], [0.0, 0.02, 0.17, 0.17]])
        parts.push(ellipse(cx + fx * rx, cy + fy * ry, sx * rx, sy * ry * 1.25, { fill: C.chrom }));
      parts.push(ellipse(cx + 0.14 * rx, cy - 0.04 * ry, 0.13 * rx, 0.17 * ry, { fill: C.nucleolus }));
      if (!gaps.length) parts.push(ellipse(cx, cy, rx, ry, { stroke: C.nucLine, sw: 0.45 }));
      else {   // the envelope as arcs between the openings
        gaps.sort((g, h) => g[0] - h[0]);
        gaps.forEach(([a, w], i) => {
          const [nb, nw] = gaps[(i + 1) % gaps.length], t1 = a + w, t2 = (i + 1 < gaps.length ? nb : nb + Math.PI * 2) - nw;
          const [x1, y1] = P(t1), [x2, y2] = P(t2);
          parts.push(new fabric.Path(`M ${mm(x1)} ${mm(y1)} A ${mm(rx)} ${mm(ry)} 0 ${t2 - t1 > Math.PI ? 1 : 0} 1 ${mm(x2)} ${mm(y2)}`,
            { fill: null, stroke: C.nucLine, strokeWidth: mm(0.45), strokeLineCap: "round" }));
        });
      }
      if (o.rupture != null) {   // the nuclear reporter leaking into the cytoplasm
        const a = rad(o.rupture), [bx, by] = P(a), nx = Math.cos(a) / rx, ny = Math.sin(a) / ry, nl = Math.hypot(nx, ny), ux = nx / nl, uy = ny / nl;
        [[0.5, 0, 0.42], [1.3, 0.45, 0.36], [1.5, -0.55, 0.32], [2.3, 0.15, 0.3], [2.6, -1.05, 0.26], [3.1, 0.85, 0.24], [3.6, -0.3, 0.22]]
          .forEach(([d, sd, r]) => parts.push(circle(bx + ux * d - uy * sd, by + uy * d + ux * sd, r, { fill: C.leak, opacity: 0.85 })));
      }
      for (let i = 0; i < dots; i++) {   // lamins along the nuclear lamina: one dot ~ one unit of protein
        const t = (i / dots) * Math.PI * 2 + 0.3 + 0.13 * Math.sin(i * 2.3);
        if (gaps.some(([a, w]) => Math.abs(Math.atan2(Math.sin(t - a), Math.cos(t - a))) < w * 0.8)) continue;
        const [px, py] = P(t, 0.95); parts.push(circle(px, py, 0.5 + 0.1 * (i % 3), { fill: L.dot }));
      }
      return group(parts, o.name, "shape");
    };
    rich("5 weeks", 68, T + 3.9, 6, { ox: "center", color: C.grey, name: "Age" });
    rich("21 weeks", 103, T + 3.9, 6, { ox: "center", color: C.grey, name: "Age" });
    nucleus(68, T + 13, 13, { name: `Young nucleus (${L.protein})` });
    arrowMm(77.5, T + 13, 93.4, T + 13, { color: "#a1a1a6", sw: 0.45, head: 1.8, name: "With age" });
    rich(L.ageNote, 85.4, T + 10.6, 5.4, { ox: "center", color: L.color, bold: light, name: "With age" });
    nucleus(103, T + 13.4, L.old, light ? { bleb: -52, rupture: 24, name: `Old nucleus (${L.protein})` } : { name: `Old nucleus (${L.protein})` });
    rich(L.delta, 103, T + 21.6, 6, { ox: "center", color: L.color, name: "Change with age" });
    // turnover: AKT phosphorylates S404, which sends prelamin A to the lysosome; in HGPS aortas AKT activity is low
    const fade = light ? 0.45 : 1, ty = T + 27.4;
    const akt = [new fabric.Rect({ left: mm(61), top: mm(ty), width: mm(8), height: mm(3.3), rx: mm(1.65), ry: mm(1.65), originX: "center", originY: "center", fill: light ? C.off : C.akt }),
      new fabric.Text("AKT", { left: mm(61), top: mm(ty + 0.05), originX: "center", originY: "center", fontFamily: "Arial", fontWeight: "bold", fontSize: 5.4 * PT, fill: "#ffffff" })];
    group(akt, light ? "AKT (low activity)" : "AKT");
    arrowMm(65.6, ty, 69.4, ty, { color: light ? C.off : C.ink, sw: 0.35, head: 1.3, style: light ? "dashed" : "activate", name: "phosphorylates" });
    group([circle(71.2, ty, 1.25, { fill: C.phos, opacity: fade }),
      new fabric.Text("P", { left: mm(71.2), top: mm(ty + 0.05), originX: "center", originY: "center", fontFamily: "Arial", fontWeight: "bold", fontSize: 5 * PT, fill: "#ffffff", opacity: fade })], "Phospho-S404");
    rich("S404", 71.2, ty + 2.65, 4.4, { ox: "center", color: C.grey, name: "S404" });
    arrowMm(73, ty, 77, ty, { color: light ? C.off : C.ink, sw: 0.35, head: 1.3, style: light ? "dashed" : "activate", name: "degradation" });
    group([circle(79.2, ty, 1.9, { fill: C.lyso, stroke: C.lysoLine, sw: 0.3, opacity: fade }),
      ...[[-0.6, -0.5], [0.55, -0.3], [-0.2, 0.6], [0.6, 0.65]].map(([dx, dy]) => circle(79.2 + dx, ty + dy, 0.28, { fill: C.lysoLine, opacity: fade }))], "Lysosome");
    rich(light ? "low AKT: slow turnover" : "lysosomal turnover", 82.4, ty, 5.6, { color: light ? L.color : C.grey, bold: light, name: "Turnover" });

    // ----- column 3: the aortic wall under cyclic stretch
    const cx = 135.5, cy = T + 14.6, R = 10.6, aw = [], advR = light ? R + 1.5 : R;
    aw.push(circle(cx, cy, advR, { fill: C.adv, stroke: C.advLine, sw: 0.25 }));
    if (light) for (let i = 0; i < 22; i++) {   // adventitial fibrosis: collagen bundles
      const a = (i / 22) * Math.PI * 2 + 0.12, r = R * 0.9 + (i % 3) * 0.55, s = 0.13;
      const p = (t, k) => `${mm(cx + Math.cos(t) * (r + k))} ${mm(cy + Math.sin(t) * (r + k))}`;
      aw.push(new fabric.Path(`M ${p(a - s, 0)} Q ${p(a - s / 2, 0.45)} ${p(a, 0)} T ${p(a + s, 0)}`, { fill: null, stroke: C.fib, strokeWidth: mm(0.22), strokeLineCap: "round" }));
    }
    aw.push(circle(cx, cy, R * 0.8, { fill: C.media }));
    const lossFrom = 3.25, lossTo = 4.85, lost = (a) => light && a > lossFrom && a < lossTo;
    if (light) {   // the medial gap left by dead SMCs
      const p = (t, r) => `${mm(cx + Math.cos(t) * r)} ${mm(cy + Math.sin(t) * r)}`;
      aw.push(new fabric.Path(`M ${p(lossFrom, R * 0.5)} L ${p(lossFrom, R * 0.8)} A ${mm(R * 0.8)} ${mm(R * 0.8)} 0 0 1 ${p(lossTo, R * 0.8)} L ${p(lossTo, R * 0.5)} A ${mm(R * 0.5)} ${mm(R * 0.5)} 0 0 0 ${p(lossFrom, R * 0.5)} Z`,
        { fill: "#f8ecd9", stroke: C.pg, strokeWidth: mm(0.22), strokeDashArray: [mm(0.7), mm(0.55)], strokeLineJoin: "round" }));
    }
    for (const f of [0.8, 0.7, 0.6, 0.5]) aw.push(circle(cx, cy, R * f, { stroke: C.elastic, sw: 0.22 }));
    [[0.75, 0], [0.65, 0.5], [0.55, 0.25]].forEach(([f, off]) => {
      const r = R * f, n = Math.round((2 * Math.PI * r) / 2.55);
      for (let i = 0; i < n; i++) {
        const a = ((i + off) / n) * Math.PI * 2, deg = (a * 180) / Math.PI + 90, x = cx + Math.cos(a) * r, y2 = cy + Math.sin(a) * r;
        if (lost(a)) { if (i % 4 === 0) aw.push(circle(x, y2, 0.22, { fill: C.leak, opacity: 0.7 })); continue; }
        aw.push(ellipse(x, y2, 1.12, 0.4, { angle: deg, fill: C.smc, stroke: C.smcLine, sw: 0.08, opacity: 0.92 }));
        aw.push(ellipse(x, y2, 0.42, 0.17, { angle: deg, fill: C.smcNuc }));
      }
    });
    aw.push(circle(cx, cy, R * 0.5 - 0.05, { fill: "#ffffff", stroke: "#ffc9c9", sw: 0.3 }));
    group(aw, light ? "Aorta (HGPS: SMC loss, fibrosis)" : "Aorta (normal media)");
    for (const deg of [45, 135, 225, 315]) {   // pulsatile stretch of the wall
      const a = (deg * Math.PI) / 180, r1 = advR + 0.7, r2 = advR + 3.1;
      arrowMm(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * r2, cy + Math.sin(a) * r2, { color: "#a1a1a6", sw: 0.32, head: 1.15, name: "Stretch" });
    }
    arrowMm(112.2, T + 13, 119.6, T + 13.6, { color: light ? L.color : "#a1a1a6", sw: 0.45, head: 1.8, name: light ? "Ruptures → SMC death" : "Intact" });
    if (light) rich("ruptures", 115.6, T + 10.4, 5, { ox: "center", color: L.color, bold: true, name: "ruptures" });
    rich(L.outcome[0], 152.8, T + 8.4, 8, { bold: true, color: L.color, name: "Outcome" });
    rich(L.outcome[1], 152.8, T + 12.4, 6, { color: C.ink, name: "Outcome timing" });
    if (L.outcome[2]) rich(L.outcome[2], 152.8, T + 15.8, 6, { color: C.grey, name: "Outcome detail" });
    else rich("…but raising prelamin A synthesis in SMCs does cause SMC loss", 152.8, T + 15, 5.4, { width: 21.5, oy: "top", color: C.grey, italic: true, name: "Prelamin A dose note" });
  }

  // ----- what is the same in both models
  const badge = (cx, cy, w, h, lines) => {
    c.add(new fabric.Rect({ left: mm(cx), top: mm(cy), width: mm(w), height: mm(h), rx: mm(h / 2), ry: mm(h / 2), originX: "center", originY: "center",
      fill: "#ffffff", stroke: C.hair, strokeWidth: mm(0.25), shadow: new fabric.Shadow({ color: "rgba(0,0,0,0.08)", blur: 6, offsetY: 1 }), bcType: "shape", bcName: "Badge" }));
    lines.forEach(([s, pt, col, bold], i) => rich(s, cx, cy + (i - (lines.length - 1) / 2) * 2.5, pt, { ox: "center", color: col, bold, name: "Badge text" }));
  };
  badge(27.6, 56, 41, 7.4, [["=  equally toxic in cultured SMCs", 5.8, C.ink, true], ["lamina gaps · nuclear ruptures · death under stretch", 4.6, C.grey, false]]);
  badge(68, 56, 27, 4.8, [["=  equal levels at 5 weeks", 5.6, C.ink, true]]);

  // ----- take-home message
  c.add(new fabric.Rect({ left: mm(4), top: mm(93.6), width: mm(172), height: mm(9.4), rx: mm(2.6), ry: mm(2.6), fill: C.ink, bcType: "shape", bcName: "Message bar" }));
  rich("**Same damage per molecule, different fate.** Progerin escapes AKT-driven turnover and builds up in the aorta, where cyclic stretch ruptures weakened nuclei and smooth muscle cells are lost.",
    90, 98.3, 6.6, { width: 164, ox: "center", color: "#ffffff", align: "center", name: "Take-home message" });
  rich("doi.org/10.1038/s41419-025-07853-0", 176, 105.6, 4.8, { ox: "right", color: C.grey, name: "DOI" });
};
