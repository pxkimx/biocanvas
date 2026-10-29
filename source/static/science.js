/* BioCanvas science tools: text, lipid bilayer, DNA helix, cells, scale bars, panel letters, icons, palettes. */
const S = BC.science = {};

// colour palettes (Okabe–Ito and Tol are colour-blind safe)
BC.palettes = {
  "Okabe–Ito (colour-blind safe)": ["#000000", "#E69F00", "#56B4E9", "#009E73", "#F0E442", "#0072B2", "#D55E00", "#CC79A7"],
  "Tol bright": ["#4477AA", "#EE6677", "#228833", "#CCBB44", "#66CCEE", "#AA3377", "#BBBBBB"],
  "Fluorophores": ["#2b6cff", "#20c997", "#3ddc5a", "#ffd43b", "#ff922b", "#ff3b3b", "#c43bff", "#ffffff"],
  "Viridis": ["#440154", "#482878", "#3e4a89", "#31688e", "#26828e", "#1f9e89", "#35b779", "#6ece58", "#b5de2b", "#fde725"],
  "Pastel cell": ["#fde2e4", "#fad2e1", "#e2ece9", "#bee1e6", "#f0efeb", "#dfe7fd", "#cddafd", "#fff1c1"],
  "Greys": ["#000000", "#333333", "#555555", "#777777", "#999999", "#bbbbbb", "#dddddd", "#ffffff"],
};

S.addText = function (x, y, text = "Label", opts = {}) {
  const st = BC.style;
  const t = new fabric.IText(text, { left: x, top: y, fontFamily: opts.font || st.font, fontSize: (opts.pt || st.fontPt) * PT,
    fill: opts.color || st.textColor, fontWeight: opts.bold ? "bold" : "normal", bcType: "text", bcName: "Text",
    originX: opts.originX || "left", originY: opts.originY || "top", textAlign: opts.align || "left" });
  BC.ed.add(t, { center: false });
  if (!opts.noEdit) { t.enterEditing(); t.selectAll(); }
  return t;
};

// ---------- lipid bilayer along a drawn path ----------
function resample(points, step) {
  const out = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1]; const b = points[i];
    let seg = Math.hypot(b.x - a.x, b.y - a.y);
    while (carry + seg >= step) {
      const t = (step - carry) / seg;
      a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      out.push(a); seg = Math.hypot(b.x - a.x, b.y - a.y); carry = 0;
    }
    carry += seg;
  }
  return out;
}
function smooth(points, k = 3) {
  if (points.length < 3) return points;
  return points.map((p, i) => {
    let sx = 0, sy = 0, n = 0;
    for (let j = Math.max(0, i - k); j <= Math.min(points.length - 1, i + k); j++) { sx += points[j].x; sy += points[j].y; n++; }
    return { x: sx / n, y: sy / n };
  });
}
S.membranePreview = function (pts) {
  const d = "M " + pts.map((p) => `${p.x} ${p.y}`).join(" L ");
  return new fabric.Path(d, { fill: null, stroke: "#e8a33d", strokeWidth: 4 * PXMM, strokeLineCap: "round", strokeLineJoin: "round", opacity: 0.55, objectCaching: false });
};
S.membrane = function (pts, opts = {}) {
  const head = (opts.headMm || 1.1) * PXMM, gap = head * 1.08;
  const thick = (opts.thickMm || 4.2) * PXMM;
  const path = resample(smooth(pts.map((p) => ({ x: p.x, y: p.y })), 4), gap);
  if (path.length < 2) path.push({ x: path[0].x + gap, y: path[0].y });
  const parts = [];
  const headColor = opts.head || "#e8a33d", tailColor = opts.tail || "#c9a16b";
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    let nx = -(b.y - a.y), ny = b.x - a.x; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
    const p = path[i];
    for (const side of [1, -1]) {
      const hx = p.x + side * nx * (thick / 2 - head / 2), hy = p.y + side * ny * (thick / 2 - head / 2);
      const tx = p.x + side * nx * head * 0.15, ty = p.y + side * ny * head * 0.15;
      const off = head * 0.22, ox = (b.x - a.x) / (Math.hypot(b.x - a.x, b.y - a.y) || 1) * off, oy = (b.y - a.y) / (Math.hypot(b.x - a.x, b.y - a.y) || 1) * off;
      parts.push(new fabric.Line([hx - ox, hy - oy, tx - ox, ty - oy], { stroke: tailColor, strokeWidth: head * 0.16, strokeLineCap: "round" }));
      parts.push(new fabric.Line([hx + ox, hy + oy, tx + ox, ty + oy], { stroke: tailColor, strokeWidth: head * 0.16, strokeLineCap: "round" }));
      parts.push(new fabric.Circle({ left: hx, top: hy, radius: head / 2, fill: headColor, stroke: "#9c6418", strokeWidth: head * 0.06, originX: "center", originY: "center" }));
    }
  }
  return new fabric.Group(parts, { bcType: "membrane", bcName: "Lipid bilayer", objectCaching: true });
};

// ---------- DNA double helix ----------
S.dna = function (opts = {}) {
  const L = (opts.lengthMm || 60) * PXMM, R = (opts.widthMm || 9) * PXMM / 2, turns = opts.turns || 3;
  const n = 120, a = [], b = [];
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * L, ph = (i / n) * turns * Math.PI * 2;
    a.push([x, R + R * Math.sin(ph)]); b.push([x, R + R * Math.sin(ph + Math.PI)]);
  }
  const strand = (pts, c) => new fabric.Path("M " + pts.map((p) => p.join(" ")).join(" L "), { fill: null, stroke: c, strokeWidth: 0.9 * PXMM, strokeLineCap: "round" });
  const bases = [], colors = ["#E69F00", "#56B4E9", "#009E73", "#CC79A7"];
  const steps = turns * 10;
  for (let k = 1; k < steps; k++) {
    const x = (k / steps) * L, ph = (k / steps) * turns * Math.PI * 2;
    const y1 = R + R * Math.sin(ph), y2 = R + R * Math.sin(ph + Math.PI);
    bases.push(new fabric.Line([x, y1, x, (y1 + y2) / 2], { stroke: colors[k % 4], strokeWidth: 0.55 * PXMM }));
    bases.push(new fabric.Line([x, (y1 + y2) / 2, x, y2], { stroke: colors[(k + 2) % 4], strokeWidth: 0.55 * PXMM }));
  }
  return new fabric.Group([...bases, strand(a, opts.c1 || "#1f4e8c"), strand(b, opts.c2 || "#d6336c")], { bcType: "dna", bcName: "DNA helix" });
};

// ---------- a stylised eukaryotic cell ----------
S.cell = function (opts = {}) {
  const W = (opts.widthMm || 60) * PXMM, H = W * 0.72;
  const parts = [
    new fabric.Ellipse({ left: 0, top: 0, rx: W / 2, ry: H / 2, fill: opts.fill || "#fde9dc", stroke: "#d9906a", strokeWidth: 0.9 * PXMM, bcName: "Plasma membrane" }),
    new fabric.Ellipse({ left: W * 0.36, top: H * 0.28, rx: W * 0.16, ry: H * 0.2, fill: "#c9d7f8", stroke: "#5b74b8", strokeWidth: 0.6 * PXMM }),
    new fabric.Circle({ left: W * 0.47, top: H * 0.42, radius: W * 0.04, fill: "#6d84c4" }),
  ];
  const mito = (x, y, ang) => {
    const g = new fabric.Group([
      new fabric.Ellipse({ left: 0, top: 0, rx: W * 0.055, ry: W * 0.024, fill: "#f6b3a6", stroke: "#c75c4b", strokeWidth: 0.35 * PXMM }),
      new fabric.Path(`M ${W * 0.015} ${W * 0.024} q ${W * 0.012} ${-W * 0.03} ${W * 0.024} 0 t ${W * 0.024} 0 t ${W * 0.024} 0`, { fill: null, stroke: "#c75c4b", strokeWidth: 0.25 * PXMM }),
    ], { left: x, top: y, angle: ang });
    return g;
  };
  parts.push(mito(W * 0.12, H * 0.3, -20), mito(W * 0.7, H * 0.25, 25), mito(W * 0.62, H * 0.72, -10), mito(W * 0.18, H * 0.68, 15));
  for (let i = 0; i < 4; i++) parts.push(new fabric.Path(`M ${W * 0.3} ${H * (0.62 + i * 0.05)} q ${W * 0.06} ${-H * 0.05} ${W * 0.12} 0 t ${W * 0.12} 0`, { fill: null, stroke: "#9b8bd6", strokeWidth: 0.35 * PXMM }));
  for (let i = 0; i < 3; i++) parts.push(new fabric.Path(`M ${W * 0.7} ${H * (0.4 + i * 0.045)} q ${W * 0.05} ${-H * 0.04} ${W * 0.1} 0`, { fill: null, stroke: "#5fae8b", strokeWidth: 0.45 * PXMM, strokeLineCap: "round" }));
  return new fabric.Group(parts, { bcType: "cell", bcName: "Cell" });
};

// ---------- scale bar (calibrated against an image when the user gives its pixel size) ----------
S.scaleBar = function (x0, y0, lineObj) {
  const ln = lineObj, len = Math.hypot(ln.x2 - ln.x1, ln.y2 - ln.y1);
  const bar = new fabric.Rect({ left: 0, top: 0, width: Math.max(len, 4), height: 0.9 * PXMM, fill: "#000000" });
  const label = new fabric.Text("10 µm", { left: Math.max(len, 4) / 2, top: 1.4 * PXMM, originX: "center", fontFamily: "Arial", fontSize: 7 * PT, fill: "#000000" });
  return new fabric.Group([bar, label], { left: Math.min(ln.x1, ln.x2), top: Math.min(ln.y1, ln.y2), bcType: "scalebar", bcName: "Scale bar" });
};
// on a selected image: ask µm per image pixel (from the microscope / metadata), never assume it
S.calibratedScaleBar = function () {
  const img = BC.ed.selected().find((o) => o.type === "image");
  if (!img) return BC.ui.toast("Select a microscopy image first, then add a calibrated scale bar.");
  const um = parseFloat(prompt("Pixel size of this image in µm per pixel (from the microscope or file metadata):", ""));
  if (!(um > 0)) return BC.ui.toast("Scale bar not added: a pixel size is needed. BioCanvas never guesses it.");
  const length = parseFloat(prompt("Scale bar length in µm:", "10"));
  if (!(length > 0)) return;
  const pxOnImage = length / um, widthPx = pxOnImage * img.scaleX;
  const r = img.getBoundingRect(true, true);
  const bar = new fabric.Rect({ left: 0, top: 0, width: widthPx, height: Math.max(2, r.height * 0.012), fill: "#ffffff" });
  const label = new fabric.Text(`${length} µm`, { left: widthPx / 2, top: bar.height + 1.5, originX: "center", fontFamily: "Arial", fontSize: 7 * PT, fill: "#ffffff" });
  const g = new fabric.Group([bar, label], { left: r.left + r.width - widthPx - r.width * 0.05, top: r.top + r.height - r.height * 0.1, bcType: "scalebar", bcName: `Scale bar ${length} µm`, scaleBarUm: um });
  BC.ed.add(g, { center: false });
};

// ---------- panel letters A, B, C … in reading order ----------
S.panelLetters = function () {
  const ed = BC.ed, sel = ed.selected().filter((o) => o.bcType !== "panelLetter");
  if (sel.length < 1) return BC.ui.toast("Select the panels (images or groups) to letter, then try again.");
  const rects = sel.map((o) => ({ o, r: o.getBoundingRect(true, true) }));
  const rowH = Math.min(...rects.map((x) => x.r.height)) * 0.5;
  rects.sort((a, b) => (Math.abs(a.r.top - b.r.top) < rowH ? a.r.left - b.r.left : a.r.top - b.r.top));
  ed.canvas.discardActiveObject();
  const made = rects.map((x, i) => {
    const t = new fabric.Text(String.fromCharCode(65 + i), { left: x.r.left - 1.5 * PXMM, top: x.r.top - 1.5 * PXMM, originX: "right", originY: "bottom",
      fontFamily: "Arial", fontWeight: "bold", fontSize: 10 * PT, fill: "#000000", bcType: "panelLetter", bcName: `Panel ${String.fromCharCode(65 + i)}` });
    t.set({ originX: "left", originY: "top", left: Math.max(0, x.r.left - 4 * PXMM), top: Math.max(0, x.r.top - 4.5 * PXMM) });
    ed.canvas.add(t); return t;
  });
  ed.canvas.setActiveObject(new fabric.ActiveSelection(made, { canvas: ed.canvas }));
  ed.canvas.requestRenderAll(); ed.commit();
};

// ---------- icons from the library ----------
S.iconCache = new Map();   // icon id -> SVG text
S.loadIcon = async function (meta) {
  let txt = S.iconCache.get(meta.id);
  if (!txt) {
    const r = await fetch(BC.iconUrl(meta.id));
    if (!r.ok) throw new Error("That icon isn't in the library any more.");
    txt = await r.text(); S.iconCache.set(meta.id, txt);
  }
  return new Promise((resolve, reject) => fabric.loadSVGFromString(txt, (objects, options) => {
    let objs = (objects || []).filter(Boolean);
    if (!objs.length) return reject(new Error("This icon could not be read."));
    // some icons carry stray text labels whose transforms Fabric misplaces far outside the drawing: drop those
    const shapes = objs.filter((o) => !/text/i.test(o.type));
    if (shapes.length) {
      const bs = shapes.map((o) => o.getBoundingRect(true, true));
      const x0 = Math.min(...bs.map((b) => b.left)), y0 = Math.min(...bs.map((b) => b.top));
      const x1 = Math.max(...bs.map((b) => b.left + b.width)), y1 = Math.max(...bs.map((b) => b.top + b.height));
      const mx = (x1 - x0) * 0.1, my = (y1 - y0) * 0.1;
      objs = objs.filter((o) => {
        if (!/text/i.test(o.type)) return true;
        const c = o.getCenterPoint();
        return c.x >= x0 - mx && c.x <= x1 + mx && c.y >= y0 - my && c.y <= y1 + my;
      });
    }
    resolve(fabric.util.groupSVGElements(objs, options));
  }));
};
S.insertIcon = async function (meta, at, widthMm = 25) {
  const ed = BC.ed;
  try {
    const g = await S.loadIcon(meta);
    const w = g.width * (g.scaleX || 1) || 1;
    const scale = (widthMm * PXMM) / w;
    g.set({ scaleX: scale, scaleY: scale, bcType: "icon", bcName: meta.name, iconId: meta.id, iconName: meta.name,
      iconSource: meta.source, iconLicense: meta.license, iconAuthor: meta.author });
    if (at) g.set({ left: at.x, top: at.y, originX: "center", originY: "center" });
    ed.add(g, { center: !at });
    return g;
  } catch (e) { BC.ui.toast(e.message); return null; }
};

// colours used inside an icon / group, and recolouring by swapping one colour for another everywhere in it
const leaves = (o) => (o._objects ? o._objects.flatMap(leaves) : [o]);
const norm = (c) => { if (!c || typeof c !== "string" || c === "none" || c === "transparent") return null; try { return "#" + new fabric.Color(c).toHex().toLowerCase(); } catch { return null; } };
S.colorsOf = function (o) {
  const counts = new Map();
  for (const l of leaves(o)) for (const k of ["fill", "stroke"]) { const c = norm(l[k]); if (c) counts.set(c, (counts.get(c) || 0) + 1); }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c]) => c);
};
S.recolor = function (o, from, to) {
  for (const l of leaves(o)) for (const k of ["fill", "stroke"]) if (norm(l[k]) === norm(from)) l.set(k, "#" + to.replace("#", ""));
  o.dirty = true; if (o._objects) o.forEachObject?.((c) => (c.dirty = true));
  BC.ed.canvas.requestRenderAll(); BC.ed.commitSoon();
};
S.tint = function (o, color) {   // make a whole icon one colour, keeping light/dark shading
  const base = new fabric.Color(color).getSource();
  for (const l of leaves(o)) for (const k of ["fill", "stroke"]) {
    const c = norm(l[k]); if (!c) continue;
    const src = new fabric.Color(c).getSource(), lum = (0.299 * src[0] + 0.587 * src[1] + 0.114 * src[2]) / 255;
    const mix = (v) => Math.round(v * (0.35 + lum * 0.65) + 255 * (lum > 0.85 ? (lum - 0.85) * 3 : 0));
    l.set(k, new fabric.Color(`rgb(${base.slice(0, 3).map(mix).map((v) => Math.min(255, v)).join(",")})`).toHex().replace(/^/, "#"));
  }
  o.dirty = true; BC.ed.canvas.requestRenderAll(); BC.ed.commitSoon();
};

// ---------- simple shapes the library doesn't have ----------
S.receptor = function () {   // Y-shaped transmembrane receptor
  const c = "#4c6ef5", s = PXMM;
  const parts = [
    new fabric.Rect({ left: -1.2 * s, top: 0, width: 2.4 * s, height: 12 * s, rx: 1.2 * s, ry: 1.2 * s, fill: c }),
    new fabric.Rect({ left: -1.1 * s, top: -9 * s, width: 2.2 * s, height: 10 * s, rx: 1.1 * s, ry: 1.1 * s, fill: c, angle: -35 }),
    new fabric.Rect({ left: -1.1 * s, top: -9 * s, width: 2.2 * s, height: 10 * s, rx: 1.1 * s, ry: 1.1 * s, fill: c, angle: 35 }),
  ];
  return new fabric.Group(parts, { bcType: "shape", bcName: "Receptor" });
};
S.channel = function () {
  const s = PXMM, parts = [];
  for (const x of [-4, -1.4, 1.4, 4]) parts.push(new fabric.Rect({ left: x * s - 1.1 * s, top: 0, width: 2.2 * s, height: 10 * s, rx: 1.1 * s, ry: 1.1 * s, fill: x < 0 ? "#20c997" : "#12b886" }));
  return new fabric.Group(parts, { bcType: "shape", bcName: "Ion channel" });
};
S.vesicle = function () {
  const s = PXMM;
  return new fabric.Group([
    new fabric.Circle({ left: 0, top: 0, radius: 5 * s, fill: "#fff3bf", stroke: "#e8a33d", strokeWidth: 0.9 * s }),
    ...[[3, 3], [5.5, 4], [4, 6.2], [6.4, 6.4]].map(([x, y]) => new fabric.Circle({ left: x * s, top: y * s, radius: 0.6 * s, fill: "#e8590c" })),
  ], { bcType: "shape", bcName: "Vesicle" });
};
S.ligand = function () {
  const s = PXMM;
  return new fabric.Group([new fabric.Triangle({ left: 0, top: 0, width: 4 * s, height: 3.6 * s, fill: "#e64980" })], { bcType: "shape", bcName: "Ligand" });
};
S.place = function (obj) { BC.ed.add(obj); return obj; };
