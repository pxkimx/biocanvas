/* BioCanvas app: home screen, projects and autosave, import, export, AI drafts, boot. */
const A = BC.app = { project: null, saving: false, dirty: false };

const SIZES = [
  ["Single column", 85, 70, "Cell / Nature ≈ 85–89 mm"], ["1.5 column", 114, 90, "≈ 114–120 mm"],
  ["Double column", 180, 120, "≈ 174–183 mm"], ["Full page", 180, 230, "180 × 230 mm"],
  ["Graphical abstract", 101.6, 101.6, "1200 px square at 300 dpi"], ["Slide 16:9", 254, 142.9, "PowerPoint / Keynote"],
  ["A4 portrait", 210, 297, "posters, handouts"], ["Square", 100, 100, "social, icons"],
];
const sizeButtons = (sel) => SIZES.map(([n, w, h, d], i) => `<button type="button" class="size ${sel === i ? "sel" : ""}" data-i="${i}"><b>${n}</b><span class="d">${w} × ${h} mm · ${d}</span></button>`).join("");

// ---------------- screens ----------------
A.showEditor = function () {
  document.body.classList.remove("at-home");
  $("#home").classList.add("hidden"); $("#editor").classList.remove("hidden");
  requestAnimationFrame(() => { ed.resize(); ed.fit(); });
};
A.goHome = async function () {
  await A.saveNow();
  A.project = null;
  document.body.classList.add("at-home");
  $("#editor").classList.add("hidden"); $("#home").classList.remove("hidden");
  A.renderRecent();
};
A.renderRecent = async function () {
  const list = await UI.api("/api/projects").catch(() => []);
  const q = ($("#projSearch").value || "").toLowerCase();
  const rows = list.filter((p) => !q || p.name.toLowerCase().includes(q));
  $("#recent").innerHTML = rows.length ? rows.map((p) => `<div class="proj" data-id="${p.id}">
      <div class="thumb${p.thumb ? "" : " empty"}" ${p.thumb ? `style="background-image:url('/api/projects/${p.id}/thumb.png?t=${p.modified}')"` : ""}></div>
      <div class="meta"><b>${esc(p.name)}</b><span>${p.width_mm} × ${p.height_mm} mm · ${new Date(p.modified * 1000).toLocaleString()}</span></div>
      <div class="acts"><button data-act="rename">Rename</button><button data-act="dup">Copy</button><button data-act="del">Delete</button></div></div>`).join("")
    : `<p class="muted">${list.length ? "No figures match." : "No figures yet. Start a new one above, from a template, or with an AI draft."}</p>`;
};

// ---------------- projects ----------------
A.create = async function (name, w, h) {
  const p = await UI.post("/api/projects", { name, width_mm: w, height_mm: h });
  await A.open(p.id);
  return p;
};
A.open = async function (id) {
  const p = await UI.api(`/api/projects/${id}`);
  A.project = p;
  $("#docName").value = p.name;
  A.showEditor();
  ed.loading = true;
  ed.doc = { width_mm: p.width_mm, height_mm: p.height_mm, background: p.background || "#ffffff" };
  await new Promise((res) => ed.canvas.loadFromJSON(p.canvas || { objects: [] }, res));
  ed.makeArtboard(); ed.loading = false;
  ed.undo = [ed.snapshot()]; ed.redo = [];
  ed.setTool("select"); ed.fit(); ed.emit("objects"); ed.emit("selection");
  A.dirty = false; A.setSaveState("Saved");
};
A.setSaveState = (s) => { $("#saveState").textContent = s; };
let saveTimer;
ed.onChange.push((w) => { if (w === "dirty" && A.project && !ed.loading) { A.dirty = true; A.rev++; A.setSaveState("Editing…"); clearTimeout(saveTimer); saveTimer = setTimeout(() => A.saveNow(), 1200); } });
A.thumb = function () {
  const scale = 320 / Math.max(ed.abW(), ed.abH());
  return ed.withPlainView(() => {
    const shadow = ed.artboard.shadow; ed.artboard.shadow = null; ed.canvas.renderAll();
    const url = ed.canvas.toDataURL({ format: "png", left: 0, top: 0, width: ed.abW(), height: ed.abH(), multiplier: scale });
    ed.artboard.shadow = shadow; return url;
  });
};
// Every change bumps A.rev. A save remembers the rev it captured and only marks the figure saved if nothing changed
// while it was uploading; saves never overlap (a change during a save queues one more save right after it).
A.rev = 0; let saving = null;
A.saveNow = async function (announce) {
  if (saving) { await saving.catch(() => {}); if (!A.dirty && !announce) return; }
  if (!A.project || !A.dirty && !announce) return;
  clearTimeout(saveTimer);
  const p = A.project, rev = A.rev;
  const body = { name: $("#docName").value || "Untitled figure", width_mm: ed.doc.width_mm, height_mm: ed.doc.height_mm,
    background: ed.doc.background, canvas: ed.canvas.toJSON(BC.PROPS), thumb: A.thumb() };
  A.setSaveState("Saving…");
  saving = UI.post(`/api/projects/${p.id}`, body, "PUT");
  try {
    await saving;
    if (A.project === p && A.rev === rev) { A.dirty = false; A.setSaveState("Saved " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })); }
    else if (A.project === p) { A.setSaveState("Editing…"); clearTimeout(saveTimer); saveTimer = setTimeout(() => A.saveNow(), 400); }
    if (announce) UI.toast("Saved");
  } catch (e) { A.setSaveState("Not saved!"); UI.toast("Couldn't save: " + e.message, 5000); }
  finally { saving = null; }
};
A.newFigure = function () { $("#home").classList.contains("hidden") ? A.sizeDialog(true) : $("#cw").focus(); };
A.duplicateCurrent = async function () {
  if (!A.project) return; await A.saveNow(true);
  const p = await UI.post(`/api/projects/${A.project.id}/duplicate`, {}); await A.open(p.id); UI.toast("Working on a copy");
};
A.fromTemplate = async function (id) {
  const t = BC.templates.list.find((x) => x.id === id);
  await A.saveNow();
  await A.create(t.name, t.size[0], t.size[1]);
  UI.toast(`Building “${t.name}”…`);
  await BC.templates.build(id);
  A.dirty = true; A.rev++; A.saveNow();
};
A.sizeDialog = function (asNew) {
  const d = $("#newDlg");
  $("#dlgSizes").innerHTML = sizeButtons(-1);
  $("#nw").value = asNew ? 180 : ed.doc.width_mm; $("#nh").value = asNew ? 120 : ed.doc.height_mm; $("#nbg").value = /^#/.test(ed.doc.background) ? ed.doc.background : "#ffffff";
  $("#dlgSizes").onclick = (e) => { const b = e.target.closest("[data-i]"); if (!b) return; const s = SIZES[+b.dataset.i]; $("#nw").value = s[1]; $("#nh").value = s[2]; $$("#dlgSizes .size").forEach((x) => x.classList.toggle("sel", x === b)); };
  $("#sizeGo").onclick = async () => {
    const w = +$("#nw").value, h = +$("#nh").value; if (!(w >= 10 && h >= 10)) return;
    d.close();
    if (asNew) { await A.saveNow(); await A.create("Untitled figure", w, h); }
    else ed.setArtboard(w, h, $("#nbg").value);
  };
  d.querySelector("h3").textContent = asNew ? "New figure" : "Artboard size";
  d.showModal();
};

// ---------------- import ----------------
A.pickImport = function () {
  const i = document.createElement("input"); i.type = "file"; i.accept = "image/*,.svg,.tif,.tiff"; i.multiple = true;
  i.onchange = () => [...i.files].forEach((f, k) => A.importFile(f, null, k)); i.click();
};
const placeholderAt = (p) => ed.objects().find((o) => o.bcType === "placeholder" && o.containsPoint(new fabric.Point(p.x, p.y), null, true));
A.importFile = async function (file, at, k = 0) {
  if (!A.project) return;
  const name = file.name.replace(/\.[^.]+$/, "");
  try {
    if (/\.svg$/i.test(file.name) || file.type === "image/svg+xml") {
      const txt = await file.text();
      const g = await new Promise((res, rej) => fabric.loadSVGFromString(txt, (objs, opts) => objs && objs.length ? res(fabric.util.groupSVGElements(objs.filter(Boolean), opts)) : rej(new Error("That SVG couldn't be read."))));
      g.set({ bcType: "svg", bcName: name }); A.placeImported(g, at, k); return;
    }
    let url;
    if (/\.tiff?$/i.test(file.name) || /tiff/.test(file.type)) {
      const fd = new FormData(); fd.append("file", file);
      const res = await UI.api("/api/import/image", { method: "POST", body: fd });
      url = res.png; if (res.note) UI.toast(res.note, 8000);
    } else url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); });
    const img = await new Promise((res, rej) => fabric.Image.fromURL(url, (im) => im && im.width ? res(im) : rej(new Error("That image couldn't be read.")), { crossOrigin: "anonymous" }));
    img.set({ bcType: "image", bcName: name }); A.placeImported(img, at, k);
  } catch (e) { UI.toast(`${file.name}: ${e.message}`, 5000); }
};
A.placeImported = function (obj, at, k) {
  const ph = at && placeholderAt(at);
  if (ph) {      // drop into a template panel: fit inside it and clear its hint text
    const r = ph.getBoundingRect(true, true), s = Math.min(r.width / obj.width, r.height / obj.height);
    obj.set({ scaleX: s, scaleY: s, left: r.left + r.width / 2, top: r.top + r.height / 2, originX: "center", originY: "center", bcName: `${obj.bcName} (${ph.bcName})` });
    for (const t of ed.objects()) if (t.text === "Drop an image here" && ph.containsPoint(t.getCenterPoint(), null, true)) ed.canvas.remove(t);
    ed.canvas.remove(ph);
  } else {
    const maxW = ed.abW() * 0.6, s = Math.min(1, maxW / obj.width, (ed.abH() * 0.8) / obj.height);
    obj.set({ scaleX: s, scaleY: s });
    if (at) obj.set({ left: at.x + k * 12, top: at.y + k * 12, originX: "center", originY: "center" });
  }
  ed.add(obj, { center: !at && !ph });
};
A.bindDrop = function () {
  const ws = $("#workspace"), hint = $("#dropHint");
  ws.addEventListener("dragover", (e) => { e.preventDefault(); hint.classList.remove("hidden"); });
  ws.addEventListener("dragleave", (e) => { if (!ws.contains(e.relatedTarget)) hint.classList.add("hidden"); });
  ws.addEventListener("drop", async (e) => {
    e.preventDefault(); hint.classList.add("hidden");
    const p = ed.canvas.getPointer(e);
    const iconId = e.dataTransfer.getData("text/bc-icon");
    if (iconId) return BC.science.insertIcon(UI.libMeta.get(iconId), p);
    [...e.dataTransfer.files].forEach((f, k) => A.importFile(f, p, k));
  });
  document.addEventListener("paste", (e) => {
    if (!A.project || e.target.closest?.("input, textarea") || ed.canvas.getActiveObject()?.isEditing) return;
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { e.preventDefault(); files.forEach((f, k) => A.importFile(f, null, k)); }
  });
};

// ---------------- export ----------------
const download = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const dataToBlob = (url) => fetch(url).then((r) => r.blob());
A.exportDialog = function () {
  if (!A.project) return;
  const d = $("#exportDlg");
  const upd = () => {
    const fmt = d.querySelector("input[name=fmt]:checked").value, dpi = +$("#expDpi").value;
    $$(".raster-only", d).forEach((x) => x.classList.toggle("hidden", fmt === "pdf" || fmt === "svg"));
    $$(".png-only", d).forEach((x) => x.classList.toggle("hidden", fmt !== "png")); $$(".tiff-only", d).forEach((x) => x.classList.toggle("hidden", fmt !== "tiff"));
    const px = (mmv) => Math.round((mmv / 25.4) * dpi);
    $("#expInfo").textContent = fmt === "pdf" || fmt === "svg" ? `${ed.doc.width_mm} × ${ed.doc.height_mm} mm, vector: sharp at any size. Text stays editable in Illustrator.`
      : `${px(ed.doc.width_mm)} × ${px(ed.doc.height_mm)} px at ${dpi} dpi (${ed.doc.width_mm} × ${ed.doc.height_mm} mm).`;
  };
  d.onchange = upd; upd();
  $("#expGo").onclick = async () => {
    const fmt = d.querySelector("input[name=fmt]:checked").value, dpi = +$("#expDpi").value, name = ($("#docName").value || "figure").replace(/[\\/:*?"<>|]+/g, " ");
    if (fmt === "png" || fmt === "tiff") {   // a browser can't draw a canvas past ~250 megapixels; say so instead of failing
      const w = Math.round((ed.doc.width_mm / 25.4) * dpi), h = Math.round((ed.doc.height_mm / 25.4) * dpi);
      if (!(dpi >= 72 && dpi <= 2400)) return UI.toast("Choose a resolution between 72 and 2400 dpi.", 5000);
      if (w * h > 250e6 || Math.max(w, h) > 32000)
        return UI.toast(`That would be ${w.toLocaleString()} × ${h.toLocaleString()} pixels, too large to export. Lower the dpi (600 is plenty for journals) or the artboard size; PDF and SVG have no size limit.`, 8000);
    }
    const btn = $("#expGo"); btn.disabled = true; btn.textContent = "Exporting…";
    try {
      if (fmt === "svg") download(new Blob([ed.toSVG()], { type: "image/svg+xml" }), `${name}.svg`);
      else if (fmt === "png") download(await dataToBlob(ed.toPNG(dpi, $("#expTransparent").checked)), `${name} ${dpi}dpi.png`);
      else if (fmt === "tiff") {
        const r = await fetch("/api/export/tiff", { method: "POST", headers: { "Content-Type": "application/json", "X-BioCanvas": "1" }, body: JSON.stringify({ png: ed.toPNG(dpi), dpi, cmyk: $("#expCmyk").checked, name }) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "TIFF export failed");
        download(await r.blob(), `${name} ${dpi}dpi.tiff`);
      } else await A.exportPDF(name);
      d.close(); UI.toast(`Exported ${fmt.toUpperCase()}`);
    } catch (e) { console.error(e); UI.toast("Export failed: " + e.message, 6000); }
    finally { btn.disabled = false; btn.textContent = "Export"; }
  };
  d.showModal();
};
// register a real TrueType font in the PDF for every family the figure uses (the PDF base fonts can't print µ, α, ↑…)
const fontCache = new Map();
const toB64 = (buf) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
A.embedFonts = async function (doc, svg) {
  const fams = new Set();
  svg.querySelectorAll("[font-family]").forEach((el) => fams.add(el.getAttribute("font-family").split(",")[0].trim().replace(/^['"]|['"]$/g, "")));
  for (const fam of fams) {
    if (!fam) continue;
    for (const style of ["normal", "bold", "italic", "bolditalic"]) {
      const key = `${fam.toLowerCase()}|${style}`;
      try {
        if (!fontCache.has(key)) {
          const r = await fetch(`/api/pdf-font?family=${encodeURIComponent(fam)}&style=${style}`);
          fontCache.set(key, r.ok ? toB64(await r.arrayBuffer()) : null);
        }
        const data = fontCache.get(key); if (!data) continue;
        const file = `${fam}-${style}.ttf`;
        doc.addFileToVFS(file, data); doc.addFont(file, fam, style, "Identity-H");
      } catch (e) { console.warn("font", fam, style, e); }
    }
  }
};
A.exportPDF = async function (name) {
  const w = ed.doc.width_mm, h = ed.doc.height_mm;
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: [w, h], orientation: w > h ? "landscape" : "portrait" });
  const holder = document.createElement("div"); holder.style.cssText = "position:fixed;left:-10000px;top:0;width:10px;height:10px;overflow:hidden";
  holder.innerHTML = ed.toSVG().replace(/^<\?xml[^>]*>/, "");
  document.body.appendChild(holder);
  try {
    const svg = holder.querySelector("svg");
    await A.embedFonts(doc, svg);
    if (typeof doc.svg === "function") await doc.svg(svg, { x: 0, y: 0, width: w, height: h });
    else await window.svg2pdf.svg2pdf(svg, doc, { x: 0, y: 0, width: w, height: h });
    doc.save(`${name}.pdf`);
  } finally { holder.remove(); }
};

// ---------------- AI drafts ----------------
const EXAMPLES = ["Experimental timeline: mice fed a high-fat diet for 12 weeks, glucose tolerance test at week 10, tissue collection at week 12",
  "Insulin binds its receptor at the plasma membrane, activating PI3K, then AKT, which inhibits GSK3 and promotes GLUT4 translocation",
  "CRISPR knockout workflow: guide RNA design, Cas9 delivery into cells, clonal selection, sequencing validation",
  "Progerin accumulates at the nuclear lamina in aortic smooth muscle cells, causing nuclear membrane ruptures and cell loss"];
A.aiDialog = async function () {
  const d = $("#aiDlg");
  $("#aiExamples").innerHTML = EXAMPLES.map((x, i) => `<button type="button" data-i="${i}">${esc(x.split(":")[0].slice(0, 42))}…</button>`).join("");
  $("#aiExamples").onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) $("#aiText").value = EXAMPLES[+b.dataset.i]; };
  const h = await UI.api("/api/health").catch(() => ({}));
  $("#aiState").innerHTML = h.ai === "claude-code" ? `<span style="color:var(--teal)">● Claude Code connected (your Claude plan).</span> A draft takes about 1–3 minutes.`
    : `<span style="color:var(--amber)">● Claude Code isn't signed in.</span> <button type="button" class="small" id="aiLogin">Sign in to Claude…</button> then press Draft again.`;
  $("#aiLogin")?.addEventListener("click", () => UI.post("/api/claude/login", {}).then(() => UI.toast("Finish signing in in the Terminal window and browser.", 6000)));
  $("#aiGo").onclick = () => A.runDraft();
  d.showModal();
};
A.runDraft = async function () {
  const desc = $("#aiText").value.trim();
  if (desc.length < 5) return UI.toast("Describe the figure first.");
  if (!A.project) await A.create(desc.slice(0, 60), 180, 120);
  const btn = $("#aiGo"); btn.disabled = true;
  try {
    const { job } = await UI.post("/api/ai/draft", { description: desc, width_mm: ed.doc.width_mm, height_mm: ed.doc.height_mm });
    const t0 = Date.now();
    for (;;) {
      $("#aiState").innerHTML = `<span class="spinner"></span>Claude is drafting your figure… ${Math.round((Date.now() - t0) / 1000)} s`;
      await new Promise((r) => setTimeout(r, 2500));
      const st = await UI.api(`/api/ai/draft/${job}`);
      if (st.state === "done") { await A.placeDraft(st.result); $("#aiDlg").close(); UI.toast("Draft placed. Everything is editable."); break; }
      if (st.state !== "running") throw new Error(st.error || "The draft failed.");
    }
  } catch (e) { $("#aiState").innerHTML = `<span style="color:var(--danger)">${esc(e.message)}</span>`; }
  finally { btn.disabled = false; }
};
A.placeDraft = async function (res) {
  const c = ed.canvas, m = (v) => (+v || 0) * PXMM;
  ed.loading = true;
  try {
    for (const e of res.elements) {
      if (e.type === "icon") {
        const meta = await UI.api(`/api/library/meta?id=${encodeURIComponent(e.icon)}`).catch(() => ({ id: e.icon, name: e.label || e.icon }));
        const g = await BC.science.loadIcon(meta).catch(() => null);
        if (g) {
          const s = m(e.w || 20) / (g.width || 1);
          g.set({ scaleX: s, scaleY: s, left: m(e.x), top: m(e.y), bcType: "icon", bcName: e.label || meta.name, iconId: meta.id, iconName: meta.name, iconSource: meta.source, iconLicense: meta.license, iconAuthor: meta.author });
          c.add(g);
          if (e.label) c.add(new fabric.IText(e.label, { left: m(e.x) + m(e.w || 20) / 2, top: m(e.y) + g.height * s + m(1.2), originX: "center", fontFamily: "Arial", fontSize: 7.5 * PT, fill: "#111", bcType: "text", bcName: e.label }));
        }
      } else if (e.type === "text") {
        c.add(new fabric.IText(String(e.text || ""), { left: m(e.x), top: m(e.y), fontFamily: "Arial", fontSize: (+e.size || 8) * PT, fontWeight: e.bold ? "bold" : "normal", fill: "#111", bcType: "text", bcName: String(e.text || "").slice(0, 30) }));
      } else if (e.type === "arrow" && Array.isArray(e.from) && Array.isArray(e.to)) {
        const st = ["activate", "inhibit", "dashed", "plain", "both", "dashed-inhibit"].includes(e.style) ? e.style : "activate";
        c.add(new fabric.BCArrow([m(e.from[0]), m(e.from[1]), m(e.to[0]), m(e.to[1])], { stroke: "#1b2b3a", strokeWidth: m(0.45), arrowStyle: st, headSize: m(2.4), bcName: e.label || "Arrow" }));
        if (e.label) {   // beside the arrow's midpoint, offset perpendicular to it (right of vertical arrows, above horizontal ones)
          const dx = e.to[0] - e.from[0], dy = e.to[1] - e.from[1], L = Math.hypot(dx, dy) || 1;
          let nx = -dy / L, ny = dx / L; if (ny > 0 || (Math.abs(ny) < 1e-6 && nx < 0)) { nx = -nx; ny = -ny; }
          if (Math.abs(dy) > Math.abs(dx)) { nx = Math.abs(nx); ny = 0; }
          c.add(new fabric.IText(String(e.label), { left: m((e.from[0] + e.to[0]) / 2 + nx * 2.5), top: m((e.from[1] + e.to[1]) / 2 + ny * 2.5),
            originX: Math.abs(dy) > Math.abs(dx) ? "left" : "center", originY: "center", fontFamily: "Arial", fontSize: 7 * PT, fill: "#333", bcType: "text", bcName: String(e.label).slice(0, 30) }));
        }
      } else if (e.type === "box" || e.type === "circle") {
        const fill = e.fill && e.fill !== "none" ? e.fill : "rgba(0,0,0,0)";
        const sh = e.type === "box" ? new fabric.Rect({ left: m(e.x), top: m(e.y), width: m(e.w || 30), height: m(e.h || 15), rx: e.round === false ? 0 : m(2.5), ry: e.round === false ? 0 : m(2.5), fill, stroke: "#1b2b3a", strokeWidth: m(0.3), strokeUniform: true, bcType: "shape", bcName: e.label || "Box" })
          : new fabric.Ellipse({ left: m(e.x), top: m(e.y), rx: m((e.w || 20) / 2), ry: m((e.h || e.w || 20) / 2), fill, stroke: "#1b2b3a", strokeWidth: m(0.3), strokeUniform: true, bcType: "shape", bcName: e.label || "Circle" });
        c.add(sh);
        if (e.label) c.add(new fabric.IText(e.label, { left: m(e.x + (e.w || 30) / 2), top: m(e.y + (e.h || e.w || 15) / 2), originX: "center", originY: "center", textAlign: "center", fontFamily: "Arial", fontSize: 8 * PT, fill: "#111", bcType: "text", bcName: e.label }));
      } else if (e.type === "membrane" && Array.isArray(e.from) && Array.isArray(e.to)) {
        c.add(BC.science.membrane([{ x: m(e.from[0]), y: m(e.from[1]) }, { x: m(e.to[0]), y: m(e.to[1]) }]));
      } else if (e.type === "panel") {
        c.add(new fabric.Text(String(e.letter || "A").slice(0, 2), { left: m(e.x), top: m(e.y), fontFamily: "Arial", fontWeight: "bold", fontSize: 10 * PT, fill: "#000", bcType: "panelLetter", bcName: `Panel ${e.letter}` }));
      }
    }
  } finally { ed.loading = false; c.requestRenderAll(); ed.commit(); }
  if (res.title && /^Untitled/.test($("#docName").value)) { $("#docName").value = res.title; A.dirty = true; A.rev++; A.saveNow(); }
};
A.claudeStatus = async function () {
  const s = await UI.api("/api/claude/status").catch(() => ({}));
  if (s.logged_in) return UI.toast("Claude Code is connected: AI drafts use your Claude plan.");
  if (confirm("Claude Code isn't signed in. Open Terminal to sign in with your Claude account?")) await UI.post("/api/claude/login", {});
};
A.quit = async function () {
  await A.saveNow();
  await UI.post("/api/quit", {}).catch(() => {});
  document.body.innerHTML = `<div style="display:grid;place-items:center;height:100vh;font:16px var(--sans);color:#9fb6c1">BioCanvas has stopped. Your figures are saved. You can close this tab.</div>`;
};

// ---------------- boot ----------------
addEventListener("DOMContentLoaded", async () => {
  ed.init(); UI.buildToolbar(); UI.buildMenus(); UI.buildPanel(); UI.bindLibraryGrid(); UI.bindContextMenu(); UI.bindKeys(); A.bindDrop();
  ed.setTool("select");
  $("#sizes").innerHTML = sizeButtons(2);
  $("#sizes").onclick = (e) => { const b = e.target.closest("[data-i]"); if (!b) return; const s = SIZES[+b.dataset.i]; A.create(s[0], s[1], s[2]); };
  $("#customSize").onsubmit = (e) => { e.preventDefault(); A.create("Untitled figure", +$("#cw").value || 180, +$("#ch").value || 120); };
  $("#homeAi").onclick = $("#aiBtn").onclick = () => A.aiDialog();
  $("#exportBtn").onclick = () => A.exportDialog();
  $("#brandHome").onclick = (e) => { e.preventDefault(); A.goHome(); };
  $("#quitLink").onclick = (e) => { e.preventDefault(); A.quit(); };
  $("#projSearch").oninput = () => A.renderRecent();
  $("#recent").onclick = async (e) => {
    const card = e.target.closest(".proj"); if (!card) return;
    const act = e.target.closest("[data-act]")?.dataset.act, id = card.dataset.id;
    if (act === "del") { if (confirm("Delete this figure? This can't be undone.")) { await UI.api(`/api/projects/${id}`, { method: "DELETE" }); A.renderRecent(); } return; }
    if (act === "dup") { await UI.post(`/api/projects/${id}/duplicate`, {}); A.renderRecent(); return; }
    if (act === "rename") { const p = await UI.api(`/api/projects/${id}`); const n = prompt("Name:", p.name); if (n) { await UI.post(`/api/projects/${id}`, { name: n }, "PUT"); A.renderRecent(); } return; }
    A.open(id);
  };
  $("#docName").onchange = () => { A.dirty = true; A.rev++; A.saveNow(); };
  $("#optSnap").onchange = (e) => (ed.snap = e.target.checked);
  $("#optGrid").onchange = (e) => { ed.grid = e.target.checked; ed.canvas.requestRenderAll(); };
  $("#optBg").checked = store("bg", true); BC_bg.set($("#optBg").checked);
  $("#optBg").onchange = (e) => { BC_bg.set(e.target.checked); store("bg", e.target.checked, true); };
  addEventListener("beforeunload", (e) => { if (A.dirty && !BC_PREVIEW) { A.saveNow(); e.preventDefault(); e.returnValue = ""; } });
  const h = await UI.api("/api/health").catch(() => ({}));
  $("#versionLabel").textContent = `BioCanvas ${h.version || ""}`;
  A.renderRecent(); UI.libraryState();
  const open = new URLSearchParams(location.search).get("open");
  if (open) A.open(open).catch(() => {});
});
function store(k, d, set) { try { if (set !== undefined) localStorage.setItem("bc." + k, JSON.stringify(d)); else { const v = localStorage.getItem("bc." + k); return v == null ? d : JSON.parse(v); } } catch { return d; } }
