/* BioCanvas editor core: Fabric.js canvas with a millimetre artboard, tools, rulers, smart guides, history.
 * Units: canvas units are CSS px at 96 dpi, so 1 mm = 3.7795 px. Text sizes are given in points (1 pt = 1.3333 px).
 */
const PXMM = 96 / 25.4;
const PT = 96 / 72;
const BC = window.BC = window.BC || {};
// library icon URL; ?v= (the library build) lets the browser cache icons for good and refetch after a rebuild
BC.iconUrl = (id) => `/icon/${id}.svg${BC.libVersion ? `?v=${BC.libVersion}` : ""}`;
// properties of our objects that must survive save / load / undo
BC.PROPS = ["bcType", "bcName", "iconId", "iconName", "iconSource", "iconLicense", "iconAuthor", "arrowStyle", "headSize",
  "bcLocked", "selectable", "evented", "lockMovementX", "lockMovementY", "lockScalingX", "lockScalingY", "lockRotation",
  "hasControls", "visible", "scaleBarUm"];

// ---------------- pathway arrow: a line with an activation head, inhibition bar, or both ----------------
fabric.BCArrow = fabric.util.createClass(fabric.Line, {
  type: "bcArrow",
  initialize(points, options = {}) {
    this.callSuper("initialize", points, options);
    this.set({ arrowStyle: options.arrowStyle || "activate", headSize: options.headSize || 9, strokeUniform: true,
      objectCaching: false, strokeLineCap: "butt", bcType: "arrow", perPixelTargetFind: false, padding: 6 });
    this._applyDash();
  },
  _applyDash() { this.strokeDashArray = this.arrowStyle === "dashed" || this.arrowStyle === "dashed-inhibit" ? [this.strokeWidth * 3, this.strokeWidth * 2.2] : null; },
  setStyle(s) { this.arrowStyle = s; this._applyDash(); this.dirty = true; },
  toObject(extra) { return fabric.util.object.extend(this.callSuper("toObject", extra), { arrowStyle: this.arrowStyle, headSize: this.headSize }); },
  _heads() {
    const p = this.calcLinePoints(), s = this.arrowStyle;
    const out = [];
    const end = s === "activate" || s === "dashed" || s === "both";
    const bar = s === "inhibit" || s === "dashed-inhibit";
    if (end) out.push({ kind: "tri", x: p.x2, y: p.y2, a: Math.atan2(p.y2 - p.y1, p.x2 - p.x1) });
    if (s === "both") out.push({ kind: "tri", x: p.x1, y: p.y1, a: Math.atan2(p.y1 - p.y2, p.x1 - p.x2) });
    if (bar) out.push({ kind: "bar", x: p.x2, y: p.y2, a: Math.atan2(p.y2 - p.y1, p.x2 - p.x1) });
    return out;
  },
  _triPts(h) {
    const L = this.headSize, W = this.headSize * 0.42, c = Math.cos(h.a), sn = Math.sin(h.a);
    return [[h.x + c * 1, h.y + sn * 1], [h.x - c * L - sn * W, h.y - sn * L + c * W], [h.x - c * L + sn * W, h.y - sn * L - c * W]];
  },
  _barPts(h) { const W = this.headSize * 0.7, c = Math.cos(h.a), sn = Math.sin(h.a); return [[h.x - sn * W, h.y + c * W], [h.x + sn * W, h.y - c * W]]; },
  _shaft() {   // the shaft is shortened under a triangular head so the line end doesn't poke out of the tip
    const p = this.calcLinePoints(), heads = this._heads();
    let { x1, y1, x2, y2 } = p;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    if (heads.some((h) => h.kind === "tri" && h.x === p.x2)) { x2 -= ux * this.headSize * 0.8; y2 -= uy * this.headSize * 0.8; }
    if (heads.some((h) => h.kind === "tri" && h.x === p.x1)) { x1 += ux * this.headSize * 0.8; y1 += uy * this.headSize * 0.8; }
    return { x1, y1, x2, y2, heads };
  },
  _render(ctx) {
    const { x1, y1, x2, y2, heads } = this._shaft();
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.lineWidth = this.strokeWidth; ctx.strokeStyle = this.stroke; ctx.lineCap = "butt";
    if (this.strokeDashArray) ctx.setLineDash(this.strokeDashArray);
    ctx.stroke(); ctx.setLineDash([]);
    for (const h of heads) {
      ctx.beginPath();
      if (h.kind === "tri") { const t = this._triPts(h); ctx.moveTo(...t[0]); ctx.lineTo(...t[1]); ctx.lineTo(...t[2]); ctx.closePath(); ctx.fillStyle = this.stroke; ctx.fill(); }
      else { const b = this._barPts(h); ctx.moveTo(...b[0]); ctx.lineTo(...b[1]); ctx.lineWidth = this.strokeWidth * 1.5; ctx.stroke(); }
    }
  },
  _toSVG() {
    // Fabric swaps the separate "COMMON_PARTS" item for the object's stroke, dash and transform attributes
    // onto a wrapping <g>, so the shaft and its heads share one transform; the shaft inherits stroke and dash
    const p = this._shaft(), parts = ["<g ", "COMMON_PARTS", ">\n", `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" fill="none" />\n`];
    for (const h of p.heads) {
      if (h.kind === "tri") parts.push(`<polygon points="${this._triPts(h).map((q) => q.join(",")).join(" ")}" fill="${this.stroke}" stroke="none" />\n`);
      else { const b = this._barPts(h); parts.push(`<line x1="${b[0][0]}" y1="${b[0][1]}" x2="${b[1][0]}" y2="${b[1][1]}" stroke="${this.stroke}" stroke-width="${this.strokeWidth * 1.5}" stroke-dasharray="none" />\n`); }
    }
    parts.push("</g>\n");
    return parts;
  },
});
fabric.BCArrow.fromObject = (o, cb) => { const a = new fabric.BCArrow([o.x1, o.y1, o.x2, o.y2], o); cb && cb(a); return a; };
// Fabric resolves classes as camelize("BcArrow") when loading saved figures and undo states
fabric.BcArrow = fabric.BCArrow;

// ---------------- canvas, artboard, viewport ----------------
const E = BC.ed = {
  canvas: null, artboard: null, doc: { width_mm: 180, height_mm: 120, background: "#ffffff" },
  tool: "select", arrowStyle: "activate", loading: false, guides: [], grid: false, snap: true,
  undo: [], redo: [], clip: null, onChange: [], penPts: null,
};

E.init = function () {
  const c = new fabric.Canvas("stage", { preserveObjectStacking: true, selection: true, fireRightClick: true,
    stopContextMenu: true, backgroundColor: null, targetFindTolerance: 6, uniformScaling: true });
  E.canvas = c;
  c.set({ selectionColor: "rgba(0,113,227,0.08)", selectionBorderColor: "rgba(0,113,227,0.6)", selectionLineWidth: 1 });
  fabric.Object.prototype.set({ transparentCorners: false, cornerColor: "#ffffff", cornerStrokeColor: "#0071e3",
    borderColor: "#0071e3", cornerSize: 9, cornerStyle: "circle", borderScaleFactor: 1.4 });
  E.resize();
  addEventListener("resize", E.resize);
  addEventListener("themechange", () => E.drawRulers());   // ruler colours follow the Light | Dark switch
  // keep the canvas sized to its workspace (panel resizing, window changes); stay fitted until the user zooms
  new ResizeObserver(() => { E.resize(); if (E.fitted) E.fit(20); }).observe(document.getElementById("workspace"));
  E.makeArtboard();
  E.bindEvents();
};

E.resize = function () {
  const ws = document.getElementById("workspace");
  if (!E.canvas || !ws) return;
  E.canvas.setWidth(ws.clientWidth); E.canvas.setHeight(ws.clientHeight);
  E.canvas.calcOffset(); E.canvas.requestRenderAll(); E.drawRulers();
};

E.abW = () => E.doc.width_mm * PXMM;
E.abH = () => E.doc.height_mm * PXMM;

E.makeArtboard = function () {
  const c = E.canvas;
  if (E.artboard) c.remove(E.artboard);
  E.artboard = new fabric.Rect({ left: 0, top: 0, width: E.abW(), height: E.abH(), fill: E.doc.background || "#ffffff",
    selectable: false, evented: false, excludeFromExport: true, hoverCursor: "default", bcArtboard: true, objectCaching: false,
    shadow: new fabric.Shadow({ color: "rgba(30,60,80,0.22)", blur: 30, offsetX: 0, offsetY: 6 }) });
  c.add(E.artboard); c.sendToBack(E.artboard);
};

E.setArtboard = function (w, h, bg) {
  E.doc.width_mm = +w; E.doc.height_mm = +h; if (bg) E.doc.background = bg;
  E.artboard.set({ width: E.abW(), height: E.abH(), fill: E.doc.background });
  E.canvas.requestRenderAll(); E.fit(); E.changed();
};

E.zoom = () => E.canvas.getZoom();
E.setZoom = function (z, pt) {
  E.fitted = false;
  z = Math.min(32, Math.max(0.05, z));
  const c = E.canvas;
  pt = pt || new fabric.Point(c.getWidth() / 2, c.getHeight() / 2);
  c.zoomToPoint(pt, z); E.afterView();
};
E.fit = function (tries = 0) {
  E.resize();
  const c = E.canvas, ws = document.getElementById("workspace");
  if ((!ws || ws.clientWidth < 80 || ws.clientHeight < 80) && tries < 20) {   // editor not laid out yet: fit once it is
    E.fitted = true; return void setTimeout(() => E.fit(tries + 1), 50);
  }
  const pad = Math.min(70, c.getWidth() * 0.08, c.getHeight() * 0.08);
  const z = Math.min(32, Math.max(0.05, Math.min((c.getWidth() - pad * 2) / E.abW(), (c.getHeight() - pad * 2) / E.abH())));
  E.fitted = true;
  c.setViewportTransform([z, 0, 0, z, (c.getWidth() - E.abW() * z) / 2, (c.getHeight() - E.abH() * z) / 2]);
  E.afterView();
};
E.actual = function () {   // 100% = physical size on a 96-dpi screen
  E.fitted = false;
  const c = E.canvas;
  c.setViewportTransform([1, 0, 0, 1, (c.getWidth() - E.abW()) / 2, (c.getHeight() - E.abH()) / 2]); E.afterView();
};
E.afterView = function () { E.drawRulers(); E.emit("view"); E.canvas.requestRenderAll(); };

// ---------------- objects helpers ----------------
E.objects = () => E.canvas.getObjects().filter((o) => !o.bcArtboard && !o.bcTemp);
E.selected = () => { const a = E.canvas.getActiveObject(); return !a ? [] : a.type === "activeSelection" ? a.getObjects() : [a]; };
E.add = function (obj, opts = {}) {
  const c = E.canvas;
  if (opts.center !== false && obj.left == null) {
    const ctr = E.viewCenter(); obj.set({ left: ctr.x, top: ctr.y, originX: "center", originY: "center" });
  }
  c.add(obj); obj.setCoords();
  if (opts.select !== false) c.setActiveObject(obj);
  c.requestRenderAll(); E.commit();
  return obj;
};
E.viewCenter = function () {   // centre of what is visible, clamped into the artboard
  const c = E.canvas, v = c.viewportTransform, z = v[0];
  let x = (c.getWidth() / 2 - v[4]) / z, y = (c.getHeight() / 2 - v[5]) / z;
  x = Math.min(Math.max(x, 20), E.abW() - 20); y = Math.min(Math.max(y, 20), E.abH() - 20);
  return { x, y };
};
E.pointer = (e) => E.canvas.getPointer(e);

// ---------------- history ----------------
E.snapshot = () => JSON.stringify({ doc: { ...E.doc }, canvas: E.canvas.toJSON(BC.PROPS) });
E.commit = function () {
  if (E.loading) return;
  const s = E.snapshot();
  if (E.undo[E.undo.length - 1] === s) return;
  E.undo.push(s); if (E.undo.length > 80) E.undo.shift();
  E.redo = [];
  E.changed();
};
E.restore = function (s, then) {
  const d = JSON.parse(s);
  E.loading = true;
  E.doc = { ...E.doc, ...d.doc };
  E.canvas.loadFromJSON(d.canvas, () => {
    E.makeArtboard(); E.canvas.renderAll(); E.loading = false; E.emit("objects"); E.emit("selection"); then && then();
  });
};
E.doUndo = function () { if (E.undo.length < 2) return; E.redo.push(E.undo.pop()); E.restore(E.undo[E.undo.length - 1], E.changed); };
E.doRedo = function () { if (!E.redo.length) return; const s = E.redo.pop(); E.undo.push(s); E.restore(s, E.changed); };
E.changed = function () { E.emit("objects"); E.emit("dirty"); };
E.emit = function (what) { for (const f of E.onChange) try { f(what); } catch (e) { console.error(e); } };

// ---------------- editing commands ----------------
E.remove = function () {
  const sel = E.selected(); if (!sel.length) return;
  E.canvas.discardActiveObject(); sel.forEach((o) => E.canvas.remove(o)); E.canvas.requestRenderAll(); E.commit();
};
E.copy = async function () { const a = E.canvas.getActiveObject(); if (!a) return; E.clip = await new Promise((r) => a.clone(r, BC.PROPS)); };
E.cut = async function () { await E.copy(); E.remove(); };
E.paste = async function (offset = 10) {
  if (!E.clip) return;
  const c = E.canvas, clone = await new Promise((r) => E.clip.clone(r, BC.PROPS));
  c.discardActiveObject();
  clone.set({ left: clone.left + offset, top: clone.top + offset, evented: true });
  if (clone.type === "activeSelection") { clone.canvas = c; clone.forEachObject((o) => c.add(o)); clone.setCoords(); }
  else c.add(clone);
  E.clip.top += offset; E.clip.left += offset;
  c.setActiveObject(clone); c.requestRenderAll(); E.commit();
};
E.duplicate = async function () { await E.copy(); await E.paste(12); };
E.group = function () {
  const a = E.canvas.getActiveObject(); if (!a || a.type !== "activeSelection") return;
  const g = a.toGroup(); g.bcName = "Group"; E.canvas.requestRenderAll(); E.commit();
};
E.ungroup = function () {
  const a = E.canvas.getActiveObject(); if (!a || a.type !== "group") return;
  a.toActiveSelection(); E.canvas.requestRenderAll(); E.commit();
};
E.order = function (how) {
  const c = E.canvas;
  for (const o of E.selected()) {
    if (how === "front") c.bringToFront(o); else if (how === "back") c.sendToBack(o);
    else if (how === "forward") c.bringForward(o); else c.sendBackwards(o);
  }
  c.sendToBack(E.artboard); c.requestRenderAll(); E.commit();
};
E.setLocked = function (o, locked) {
  o.set({ bcLocked: locked, selectable: !locked, evented: !locked, lockMovementX: locked, lockMovementY: locked,
    lockScalingX: locked, lockScalingY: locked, lockRotation: locked, hasControls: !locked });
};
E.align = function (how) {
  const sel = E.selected(); if (!sel.length) return;
  const c = E.canvas; const a = c.getActiveObject();
  const single = sel.length === 1;
  c.discardActiveObject();
  const rects = sel.map((o) => o.getBoundingRect(true, true));
  const ref = single ? { left: 0, top: 0, width: E.abW(), height: E.abH() } : {
    left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)),
    width: Math.max(...rects.map((r) => r.left + r.width)) - Math.min(...rects.map((r) => r.left)),
    height: Math.max(...rects.map((r) => r.top + r.height)) - Math.min(...rects.map((r) => r.top)) };
  sel.forEach((o, i) => {
    const r = rects[i]; let dx = 0, dy = 0;
    if (how === "left") dx = ref.left - r.left; if (how === "right") dx = ref.left + ref.width - (r.left + r.width);
    if (how === "hcenter") dx = ref.left + ref.width / 2 - (r.left + r.width / 2);
    if (how === "top") dy = ref.top - r.top; if (how === "bottom") dy = ref.top + ref.height - (r.top + r.height);
    if (how === "vcenter") dy = ref.top + ref.height / 2 - (r.top + r.height / 2);
    o.set({ left: o.left + dx, top: o.top + dy }); o.setCoords();
  });
  if (how === "hdist" || how === "vdist") {
    const key = how === "hdist" ? "left" : "top", size = how === "hdist" ? "width" : "height";
    const order = sel.map((o, i) => ({ o, r: rects[i] })).sort((p, q) => p.r[key] - q.r[key]);
    if (order.length > 2) {
      const total = order.reduce((s, x) => s + x.r[size], 0);
      const span = order[order.length - 1].r[key] + order[order.length - 1].r[size] - order[0].r[key];
      const gap = (span - total) / (order.length - 1);
      let pos = order[0].r[key] + order[0].r[size] + gap;
      for (const x of order.slice(1, -1)) { const d = pos - x.r[key]; x.o.set(key, x.o[key] + d); x.o.setCoords(); pos += x.r[size] + gap; }
    }
  }
  if (!single) c.setActiveObject(new fabric.ActiveSelection(sel, { canvas: c })); else c.setActiveObject(a);
  c.requestRenderAll(); E.commit();
};
E.flip = function (axis) { for (const o of E.selected()) o.set(axis === "x" ? "flipX" : "flipY", !o[axis === "x" ? "flipX" : "flipY"]); E.canvas.requestRenderAll(); E.commit(); };
E.nudge = function (dx, dy) {
  const a = E.canvas.getActiveObject(); if (!a) return;
  a.set({ left: a.left + dx, top: a.top + dy }); a.setCoords(); E.canvas.requestRenderAll(); E.commitSoon();
};
let commitTimer; E.commitSoon = () => { clearTimeout(commitTimer); commitTimer = setTimeout(E.commit, 350); };

// ---------------- tools ----------------
E.setTool = function (t) {
  const c = E.canvas;
  E.finishPen(false);
  E.tool = t;
  c.isDrawingMode = t === "pencil";
  if (t === "pencil") {
    c.freeDrawingBrush = new fabric.PencilBrush(c);
    c.freeDrawingBrush.color = BC.style.stroke; c.freeDrawingBrush.width = BC.style.strokeWidth * 1.5;
    c.freeDrawingBrush.decimate = 2;
  }
  c.selection = t === "select";
  c.defaultCursor = t === "hand" ? "grab" : t === "select" ? "default" : "crosshair";
  c.forEachObject((o) => { if (!o.bcArtboard && !o.bcLocked) o.evented = t === "select"; });
  if (t !== "select") c.discardActiveObject();
  c.requestRenderAll(); E.emit("tool");
};

// default styles for new objects (the properties panel and palette set these)
BC.style = { fill: "#9fd8ef", stroke: "#1b2b3a", strokeWidth: 1.2, font: "Arial", fontPt: 8, textColor: "#111111" };

let drag = null;
E.bindEvents = function () {
  const c = E.canvas;
  // wheel: scroll pans, pinch / ctrl+wheel zooms
  c.on("mouse:wheel", (opt) => {
    const e = opt.e; e.preventDefault(); e.stopPropagation();
    if (e.ctrlKey || e.metaKey) { E.setZoom(E.zoom() * Math.pow(0.99, e.deltaY), new fabric.Point(e.offsetX, e.offsetY)); }
    else { const v = c.viewportTransform; E.fitted = false; v[4] -= e.deltaX; v[5] -= e.deltaY; c.setViewportTransform(v); E.afterView(); }
  });
  c.on("mouse:down", (opt) => {
    const e = opt.e, p = E.pointer(e);
    if (E.tool === "hand" || E.spaceDown || e.button === 1) { drag = { pan: true, x: e.clientX, y: e.clientY }; c.setCursor("grabbing"); return; }
    if (E.tool === "pen") return E.penDown(p, e);
    if (["rect", "ellipse", "line", "arrow", "membrane", "text", "scalebar"].includes(E.tool)) {
      if (E.tool === "text") { BC.science.addText(p.x, p.y); E.setTool("select"); return; }
      drag = { tool: E.tool, x0: p.x, y0: p.y, obj: null, pts: [p] };
      drag.obj = E.makeShape(E.tool, p.x, p.y, p.x + 1, p.y + 1);
      if (drag.obj) { drag.obj.bcTemp = true; drag.obj.evented = false; c.add(drag.obj); }
    }
  });
  c.on("mouse:move", (opt) => {
    const e = opt.e, p = E.pointer(e);
    E.emit({ cursor: p });
    if (E.tool === "pen") return E.penMove(p);
    if (!drag) return;
    if (drag.pan) { E.fitted = false; const v = c.viewportTransform; v[4] += e.clientX - drag.x; v[5] += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; c.setViewportTransform(v); E.afterView(); return; }
    let x1 = p.x, y1 = p.y;
    if (e.shiftKey && ["rect", "ellipse"].includes(drag.tool)) { const s = Math.max(Math.abs(x1 - drag.x0), Math.abs(y1 - drag.y0)); x1 = drag.x0 + Math.sign(x1 - drag.x0 || 1) * s; y1 = drag.y0 + Math.sign(y1 - drag.y0 || 1) * s; }
    if (e.shiftKey && ["line", "arrow", "membrane", "scalebar"].includes(drag.tool)) {   // snap to 45°
      const a = Math.round(Math.atan2(y1 - drag.y0, x1 - drag.x0) / (Math.PI / 4)) * (Math.PI / 4), r = Math.hypot(x1 - drag.x0, y1 - drag.y0);
      x1 = drag.x0 + Math.cos(a) * r; y1 = drag.y0 + Math.sin(a) * r;
    }
    if (drag.tool === "membrane") drag.pts.push(new fabric.Point(x1, y1));
    c.remove(drag.obj);
    drag.obj = drag.tool === "membrane" ? BC.science.membranePreview(drag.pts) : E.makeShape(drag.tool, drag.x0, drag.y0, x1, y1);
    drag.obj.bcTemp = true; drag.obj.evented = false; c.add(drag.obj); c.requestRenderAll();
  });
  c.on("mouse:up", () => {
    if (!drag) return;
    if (drag.pan) { drag = null; c.setCursor(E.tool === "hand" ? "grab" : "default"); return; }
    const d = drag; drag = null;
    c.remove(d.obj);
    const b = d.obj.getBoundingRect(true, true);
    if (b.width < 3 && b.height < 3 && d.tool !== "text") {   // a click, not a drag: make a default-size shape
      const s = 18 * PXMM / 3.78 * 1;
      if (d.tool === "arrow" || d.tool === "line" || d.tool === "scalebar") d.obj = E.makeShape(d.tool, d.x0, d.y0, d.x0 + 15 * PXMM, d.y0);
      else if (d.tool === "membrane") d.pts = [new fabric.Point(d.x0, d.y0), new fabric.Point(d.x0 + 40 * PXMM, d.y0)];
      else d.obj = E.makeShape(d.tool, d.x0, d.y0, d.x0 + s * 1.5, d.y0 + s);
    }
    let obj = d.tool === "membrane" ? BC.science.membrane(d.pts) : d.obj;
    if (d.tool === "scalebar") obj = BC.science.scaleBar(d.x0, d.y0, d.obj);
    obj.bcTemp = false; obj.evented = true;
    E.add(obj, { center: false });
    E.setTool("select");
  });
  c.on("path:created", (opt) => { opt.path.set({ fill: null, bcType: "pencil", bcName: "Freehand" }); E.commit(); });
  c.on("object:modified", (opt) => {
    const o = opt.target;
    if (o && o.type === "bcArrow" && (o.scaleX !== 1 || o.scaleY !== 1)) E.bakeArrow(o);
    E.guides = []; E.commit();
  });
  c.on("object:moving", (opt) => E.smartGuides(opt.target));
  c.on("mouse:up", () => { if (E.guides.length) { E.guides = []; c.requestRenderAll(); } });
  c.on("selection:created", () => E.emit("selection"));
  c.on("selection:updated", () => E.emit("selection"));
  c.on("selection:cleared", () => E.emit("selection"));
  c.on("text:changed", () => E.commitSoon());
  c.on("after:render", E.drawOverlay);
  c.on("mouse:dblclick", (opt) => { if (E.tool === "pen") E.finishPen(true); else if (opt.target && opt.target.type === "group" && opt.target.bcType !== "icon") { /* enter group: ungroup for editing */ } });
};

E.makeShape = function (tool, x0, y0, x1, y1) {
  const s = BC.style, l = Math.min(x0, x1), t = Math.min(y0, y1), w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
  if (tool === "rect") return new fabric.Rect({ left: l, top: t, width: w, height: h, rx: 2.5 * PXMM, ry: 2.5 * PXMM, fill: s.fill, stroke: s.stroke, strokeWidth: s.strokeWidth, strokeUniform: true, bcType: "shape", bcName: "Rounded box" });
  if (tool === "ellipse") return new fabric.Ellipse({ left: l, top: t, rx: w / 2, ry: h / 2, fill: s.fill, stroke: s.stroke, strokeWidth: s.strokeWidth, strokeUniform: true, bcType: "shape", bcName: "Ellipse" });
  if (tool === "line" || tool === "scalebar") return new fabric.Line([x0, y0, x1, y1], { stroke: tool === "scalebar" ? "#111" : s.stroke, strokeWidth: tool === "scalebar" ? 1.6 * PXMM / 2 : s.strokeWidth * 1.4, strokeUniform: true, strokeLineCap: "round", bcType: "line", bcName: "Line" });
  if (tool === "arrow") return new fabric.BCArrow([x0, y0, x1, y1], { stroke: s.stroke, strokeWidth: s.strokeWidth * 1.4, arrowStyle: E.arrowStyle, headSize: 2.6 * PXMM, bcName: "Arrow" });
  return null;
};

// fold a scaled arrow back into plain endpoints, so its head keeps its size
E.bakeArrow = function (o) {
  const p = o.calcLinePoints(), m = o.calcTransformMatrix();
  const a = fabric.util.transformPoint({ x: p.x1, y: p.y1 }, m), b = fabric.util.transformPoint({ x: p.x2, y: p.y2 }, m);
  o.set({ scaleX: 1, scaleY: 1, angle: 0, flipX: false, flipY: false, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  o.set({ left: Math.min(a.x, b.x), top: Math.min(a.y, b.y) }); o.setCoords();
};

// ---------------- pen tool (Bezier) ----------------
E.penDown = function (p, e) {
  const c = E.canvas;
  if (!E.penPts) E.penPts = [];
  const first = E.penPts[0];
  if (first && E.penPts.length > 2 && Math.hypot(p.x - first.x, p.y - first.y) < 6 / E.zoom()) { E.finishPen(true, true); return; }
  E.penPts.push({ x: p.x, y: p.y, cx: p.x, cy: p.y });
  E.penDrag = true;
  const up = () => { E.penDrag = false; c.off("mouse:up", up); };
  c.on("mouse:up", up);
};
E.penMove = function (p) {
  if (!E.penPts || !E.penPts.length) return;
  const last = E.penPts[E.penPts.length - 1];
  if (E.penDrag) { last.cx = p.x; last.cy = p.y; }      // dragging sets the curve handle
  E.penHover = p; E.drawPenPreview();
};
E.penPath = function (pts, closed) {
  if (pts.length < 2) return null;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const c1 = { x: 2 * a.x - (a.cx === a.x && a.cy === a.y ? a.x : 2 * a.x - a.cx), y: a.cy === a.y && a.cx === a.x ? a.y : a.cy };
    const h1 = { x: a.cx, y: a.cy }, h2 = { x: 2 * b.x - b.cx, y: 2 * b.y - b.cy };
    d += ` C ${h1.x} ${h1.y} ${h2.x} ${h2.y} ${b.x} ${b.y}`;
  }
  if (closed) { const a = pts[pts.length - 1], b = pts[0]; d += ` C ${a.cx} ${a.cy} ${2 * b.x - b.cx} ${2 * b.y - b.cy} ${b.x} ${b.y} Z`; }
  return d;
};
E.drawPenPreview = function () {
  const c = E.canvas;
  if (E.penTemp) c.remove(E.penTemp);
  const pts = [...E.penPts];
  if (E.penHover && !E.penDrag) pts.push({ x: E.penHover.x, y: E.penHover.y, cx: E.penHover.x, cy: E.penHover.y });
  const d = E.penPath(pts, false);
  if (!d) { c.requestRenderAll(); return; }
  E.penTemp = new fabric.Path(d, { fill: null, stroke: "#0071e3", strokeWidth: 1.5 / E.zoom(), strokeDashArray: [4 / E.zoom(), 3 / E.zoom()], selectable: false, evented: false, bcTemp: true, objectCaching: false });
  c.add(E.penTemp); c.requestRenderAll();
};
E.finishPen = function (keep, closed = false) {
  const c = E.canvas;
  if (E.penTemp) { c.remove(E.penTemp); E.penTemp = null; }
  const pts = E.penPts; E.penPts = null; E.penHover = null;
  if (keep && pts && pts.length >= 2) {
    const s = BC.style;
    const path = new fabric.Path(E.penPath(pts, closed), { fill: closed ? s.fill : null, stroke: s.stroke, strokeWidth: s.strokeWidth * 1.3, strokeUniform: true, strokeLineCap: "round", strokeLineJoin: "round", bcType: "path", bcName: closed ? "Shape" : "Curve" });
    E.add(path, { center: false });
    E.setTool("select");
  }
  c && c.requestRenderAll();
};

// ---------------- smart guides, grid, overlay ----------------
E.smartGuides = function (o) {
  if (!E.snap) return;
  const z = E.zoom(), thr = 6 / z;
  const r = o.getBoundingRect(true, true);
  const xs = [r.left, r.left + r.width / 2, r.left + r.width];
  const ys = [r.top, r.top + r.height / 2, r.top + r.height];
  const tx = [0, E.abW() / 2, E.abW()], ty = [0, E.abH() / 2, E.abH()];
  const moving = new Set(o.type === "activeSelection" ? o.getObjects() : [o]);
  for (const other of E.objects()) {
    if (moving.has(other) || !other.visible) continue;
    const q = other.getBoundingRect(true, true);
    tx.push(q.left, q.left + q.width / 2, q.left + q.width); ty.push(q.top, q.top + q.height / 2, q.top + q.height);
  }
  let best = { dx: null, dy: null, gx: null, gy: null };
  for (const x of xs) for (const t of tx) { const d = t - x; if (Math.abs(d) < thr && (best.dx === null || Math.abs(d) < Math.abs(best.dx))) { best.dx = d; best.gx = t; } }
  for (const y of ys) for (const t of ty) { const d = t - y; if (Math.abs(d) < thr && (best.dy === null || Math.abs(d) < Math.abs(best.dy))) { best.dy = d; best.gy = t; } }
  if (E.grid && best.dx === null && best.dy === null) {      // snap to the grid when no guide is near
    const g = E.gridMm * PXMM;
    best.dx = Math.round(r.left / g) * g - r.left; best.dy = Math.round(r.top / g) * g - r.top;
  }
  if (best.dx !== null) o.left += best.dx;
  if (best.dy !== null) o.top += best.dy;
  E.guides = [best.gx !== null ? { x: best.gx } : null, best.gy !== null ? { y: best.gy } : null].filter(Boolean);
};
E.gridMm = 5;
E.drawOverlay = function () {
  const c = E.canvas, ctx = c.contextContainer, v = c.viewportTransform, z = v[0];
  ctx.save(); ctx.setTransform(v[0], v[1], v[2], v[3], v[4], v[5]);
  if (E.grid) {
    const g = E.gridMm * PXMM; ctx.beginPath();
    for (let x = g; x < E.abW(); x += g) { ctx.moveTo(x, 0); ctx.lineTo(x, E.abH()); }
    for (let y = g; y < E.abH(); y += g) { ctx.moveTo(0, y); ctx.lineTo(E.abW(), y); }
    ctx.strokeStyle = "rgba(0,113,227,0.14)"; ctx.lineWidth = 1 / z; ctx.stroke();
  }
  for (const gd of E.guides) {
    ctx.beginPath(); ctx.strokeStyle = "#ff2d55"; ctx.lineWidth = 1 / z; ctx.setLineDash([4 / z, 3 / z]);
    if (gd.x != null) { ctx.moveTo(gd.x, -2000); ctx.lineTo(gd.x, E.abH() + 2000); }
    if (gd.y != null) { ctx.moveTo(-2000, gd.y); ctx.lineTo(E.abW() + 2000, gd.y); }
    ctx.stroke();
  }
  ctx.restore();
  E.drawRulers();
};

// ---------------- rulers (millimetres, instrument style) ----------------
let rulerQueued = false;
E.drawRulers = function () {
  if (rulerQueued) return; rulerQueued = true;
  requestAnimationFrame(() => {
    rulerQueued = false;
    const c = E.canvas; if (!c) return;
    const v = c.viewportTransform, z = v[0] * PXMM;   // screen px per mm
    for (const [id, horiz] of [["rulerX", true], ["rulerY", false]]) {
      const cv = document.getElementById(id); if (!cv) continue;
      const W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1;
      if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
      const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const off = horiz ? v[4] - 24 : v[5];                  // ruler starts after the 24-px corner
      const len = horiz ? W : H;
      const step = [1, 2, 5, 10, 20, 50, 100].find((s) => s * z >= 6) || 100;
      const major = step * (step === 1 ? 10 : step === 2 ? 5 : 2);
      const start = Math.floor(-off / z / step) * step;
      const cs = getComputedStyle(document.documentElement);
      ctx.fillStyle = cs.getPropertyValue("--ruler-ink").trim() || "#6e6e73"; ctx.strokeStyle = cs.getPropertyValue("--ruler-tick").trim() || "rgba(0,0,0,0.25)"; ctx.font = "9px ui-monospace, Menlo, monospace"; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let mm = start; mm * z + off < len; mm += step) {
        const s = Math.round(mm * z + off) + 0.5; if (s < 0) continue;
        const isMajor = Math.abs(mm / major - Math.round(mm / major)) < 1e-6;
        const t = isMajor ? 10 : 4;
        if (horiz) { ctx.moveTo(s, H); ctx.lineTo(s, H - t); if (isMajor) ctx.fillText(String(mm), s + 2, 9); }
        else { ctx.moveTo(W, s); ctx.lineTo(W - t, s); if (isMajor) { ctx.save(); ctx.translate(9, s + 2); ctx.rotate(-Math.PI / 2); ctx.fillText(String(mm), -ctx.measureText(String(mm)).width, 0); ctx.restore(); } }
      }
      ctx.stroke();
      // artboard extent highlighted on the ruler
      const a0 = off, a1 = off + (horiz ? E.doc.width_mm : E.doc.height_mm) * z;
      ctx.fillStyle = "rgba(0,113,227,0.10)";
      if (horiz) ctx.fillRect(a0, 0, a1 - a0, H); else ctx.fillRect(0, a0, W, a1 - a0);
    }
  });
};

// ---------------- export helpers ----------------
E.withPlainView = function (fn) {   // render exports at 1:1 with the artboard at the origin
  const c = E.canvas, vpt = c.viewportTransform.slice(), active = c.getActiveObject(), guides = E.guides, grid = E.grid;
  c.discardActiveObject(); E.guides = []; E.grid = false;
  c.setViewportTransform([1, 0, 0, 1, 0, 0]);
  try { return fn(); } finally { c.setViewportTransform(vpt); E.grid = grid; E.guides = guides; if (active) c.setActiveObject(active); c.requestRenderAll(); }
};
E.toPNG = function (dpi = 300, transparent = false) {
  return E.withPlainView(() => {
    const c = E.canvas, bgVisible = E.artboard.visible;
    const shadow = E.artboard.shadow; E.artboard.shadow = null;
    if (transparent) E.artboard.visible = false;
    c.renderAll();
    const url = c.toDataURL({ format: "png", left: 0, top: 0, width: E.abW(), height: E.abH(), multiplier: dpi / 96, enableRetinaScaling: false });
    E.artboard.visible = bgVisible; E.artboard.shadow = shadow;
    return pngWithDpi(url, dpi);
  });
};
// write the resolution into the PNG (a pHYs chunk) so journals and Illustrator read it as e.g. 300 dpi, not 72
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u) => { let c = 0xffffffff; for (const b of u) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function pngWithDpi(url, dpi) {
  const bin = atob(url.split(",")[1]), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const ppm = Math.round(dpi / 0.0254), chunk = new Uint8Array(21), v = new DataView(chunk.buffer);
  v.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1;
  v.setUint32(17, crc32(chunk.subarray(4, 17)));
  const at = 33;   // right after the 8-byte signature and the 25-byte IHDR chunk
  const out = new Uint8Array(u.length + 21); out.set(u.subarray(0, at)); out.set(chunk, at); out.set(u.subarray(at), at + 21);
  let s = ""; for (let i = 0; i < out.length; i += 32768) s += String.fromCharCode.apply(null, out.subarray(i, i + 32768));
  return "data:image/png;base64," + btoa(s);
}
E.toSVG = function () {
  return E.withPlainView(() => {
    const c = E.canvas, W = E.abW(), H = E.abH();
    let svg = c.toSVG({ width: `${E.doc.width_mm}mm`, height: `${E.doc.height_mm}mm`, viewBox: { x: 0, y: 0, width: W, height: H } });
    if (E.doc.background && E.doc.background !== "transparent")
      svg = svg.replace(/(<svg[^>]*>)/, `$1\n<rect x="0" y="0" width="${W}" height="${H}" fill="${E.doc.background}"/>`);
    return svg;
  });
};
