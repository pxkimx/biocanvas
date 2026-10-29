/* BioCanvas UI: toolbar, menus, side-panel tabs (library, templates, style, layers, credits), shortcuts. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const UI = BC.ui = {};
const ed = BC.ed;

UI.toast = function (msg, ms = 2800) {
  const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
  clearTimeout(UI._t); UI._t = setTimeout(() => t.classList.add("hidden"), ms);
};
UI.api = async function (path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { ...(opts.headers || {}), "X-BioCanvas": "1" } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
};
UI.post = (path, body, method = "POST") => UI.api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// ---------------- toolbar ----------------
const ICONS = {
  select: '<path d="M5 3l12 8-5.5 1.4L9 18z"/>', hand: '<path d="M8 11V5a1.5 1.5 0 013 0v5m0-1V4a1.5 1.5 0 013 0v6m0-3a1.5 1.5 0 013 0v6c0 4-2.5 6-6 6s-5-1.5-6.5-4L3 13c-.6-1 .5-2.3 1.6-1.6L8 13"/>',
  text: '<path d="M5 5h14M12 5v14M9 19h6"/>', rect: '<rect x="4" y="6" width="16" height="12" rx="3"/>', ellipse: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
  line: '<path d="M5 19L19 5"/>', arrow: '<path d="M4 18L18 6M11 6h7v7"/>', pen: '<path d="M4 20l3.5-1 10-10-2.5-2.5-10 10z M13.5 6.5l2.5 2.5"/><circle cx="18.5" cy="5.5" r="1.3"/>',
  pencil: '<path d="M3 17c3-1 4-6 7-6s2 5 5 5 4-4 6-5"/>', membrane: '<circle cx="5" cy="8" r="1.8"/><circle cx="10" cy="8" r="1.8"/><circle cx="15" cy="8" r="1.8"/><circle cx="20" cy="8" r="1.8"/><circle cx="5" cy="16" r="1.8"/><circle cx="10" cy="16" r="1.8"/><circle cx="15" cy="16" r="1.8"/><circle cx="20" cy="16" r="1.8"/><path d="M5 10v4M10 10v4M15 10v4M20 10v4"/>',
  scalebar: '<path d="M4 15h16M4 13v4M20 13v4"/><path d="M9 9h6" stroke-dasharray="1 2"/>',
};
const TOOLS = [["select", "Select", "V"], ["hand", "Pan", "H"], ["text", "Text", "T"], ["rect", "Box", "R"], ["ellipse", "Ellipse / cell", "O"],
  ["line", "Line", "L"], ["arrow", "Pathway arrow", "A"], ["pen", "Pen (Bézier)", "P"], ["pencil", "Freehand", "B"], ["membrane", "Lipid bilayer brush", "M"], ["scalebar", "Scale bar", "S"]];
UI.buildToolbar = function () {
  $("#tools").innerHTML = TOOLS.map(([id, name, k]) => `<button class="tool" data-tool="${id}" title="${name} (${k})"><svg viewBox="0 0 24 24">${ICONS[id]}</svg><span class="k">${k}</span></button>`).join("");
  $("#tools").onclick = (e) => { const b = e.target.closest("[data-tool]"); if (b) ed.setTool(b.dataset.tool); };
  $("#arrowStyle").onchange = (e) => {
    ed.arrowStyle = e.target.value;
    for (const o of ed.selected()) if (o.type === "bcArrow") o.setStyle(ed.arrowStyle);
    ed.canvas.requestRenderAll(); ed.commit();
    if (ed.tool !== "arrow") ed.setTool("arrow");
  };
  $("#defFill").oninput = (e) => { BC.style.fill = e.target.value; };
  $("#defStroke").oninput = (e) => { BC.style.stroke = e.target.value; };
  $("#zoomIn").onclick = () => ed.setZoom(ed.zoom() * 1.25);
  $("#zoomOut").onclick = () => ed.setZoom(ed.zoom() / 1.25);
  $("#zoomFit").onclick = () => ed.fit();
};
ed.onChange.push((w) => {
  if (w === "tool") $$(".tool").forEach((b) => b.classList.toggle("active", b.dataset.tool === ed.tool));
  if (w === "view") { $("#zoomLabel").textContent = Math.round(ed.zoom() * 100) + "%"; }
  if (w && w.cursor) $("#stCursor").textContent = `x ${(w.cursor.x / PXMM).toFixed(1)}  y ${(w.cursor.y / PXMM).toFixed(1)} mm`;
  if (w === "objects" || w === "selection") { UI.renderLayers(); }
  if (w === "selection") { UI.renderStyle(); const n = ed.selected().length; $("#stSel").textContent = n ? `${n} selected` : ""; if (n && UI.tab !== "layers" && UI.tab !== "style" && UI.autoStyle) UI.showTab("style"); }
  if (w === "objects") $("#stBoard").textContent = `${ed.doc.width_mm} × ${ed.doc.height_mm} mm`;
});

// ---------------- menus ----------------
const isMac = /Mac/.test(navigator.platform);
const K = (s) => (isMac ? s.replace("Ctrl+", "⌘").replace("Shift+", "⇧") : s);
UI.menus = () => [
  { name: "File", items: [
    ["New figure…", "Ctrl+N", () => BC.app.newFigure()], ["Home / open…", "", () => BC.app.goHome()],
    ["Duplicate figure", "", () => BC.app.duplicateCurrent()], null,
    ["Import image or SVG…", "Ctrl+I", () => BC.app.pickImport()], ["Artboard size…", "", () => BC.app.sizeDialog()], null,
    ["Export…", "Ctrl+E", () => BC.app.exportDialog()], ["Save now", "Ctrl+S", () => BC.app.saveNow(true)], null,
    ["Quit BioCanvas", "", () => BC.app.quit()]] },
  { name: "Edit", items: [
    ["Undo", "Ctrl+Z", () => ed.doUndo()], ["Redo", "Ctrl+Shift+Z", () => ed.doRedo()], null,
    ["Cut", "Ctrl+X", () => ed.cut()], ["Copy", "Ctrl+C", () => ed.copy()], ["Paste", "Ctrl+V", () => ed.paste()],
    ["Duplicate", "Ctrl+D", () => ed.duplicate()], ["Delete", "⌫", () => ed.remove()], null,
    ["Select all", "Ctrl+A", () => UI.selectAll()]] },
  { name: "Insert", items: [
    ["Text", "T", () => BC.science.addText(ed.viewCenter().x, ed.viewCenter().y)], ["DNA double helix", "", () => BC.science.place(BC.science.dna())],
    ["Cell with organelles", "", () => BC.science.place(BC.science.cell())], ["Receptor (Y)", "", () => BC.science.place(BC.science.receptor())],
    ["Ion channel", "", () => BC.science.place(BC.science.channel())], ["Vesicle", "", () => BC.science.place(BC.science.vesicle())],
    ["Ligand", "", () => BC.science.place(BC.science.ligand())], null,
    ["Lipid bilayer (draw)", "M", () => ed.setTool("membrane")], ["Pathway arrow (draw)", "A", () => ed.setTool("arrow")],
    ["Image from file…", "Ctrl+I", () => BC.app.pickImport()]] },
  { name: "Arrange", items: [
    ["Bring to front", "Ctrl+Shift+]", () => ed.order("front")], ["Bring forward", "Ctrl+]", () => ed.order("forward")],
    ["Send backward", "Ctrl+[", () => ed.order("backward")], ["Send to back", "Ctrl+Shift+[", () => ed.order("back")], null,
    ["Group", "Ctrl+G", () => ed.group()], ["Ungroup", "Ctrl+Shift+G", () => ed.ungroup()], null,
    ["Align left", "", () => ed.align("left")], ["Align centre", "", () => ed.align("hcenter")], ["Align right", "", () => ed.align("right")],
    ["Align top", "", () => ed.align("top")], ["Align middle", "", () => ed.align("vcenter")], ["Align bottom", "", () => ed.align("bottom")],
    ["Distribute horizontally", "", () => ed.align("hdist")], ["Distribute vertically", "", () => ed.align("vdist")], null,
    ["Flip horizontal", "", () => ed.flip("x")], ["Flip vertical", "", () => ed.flip("y")],
    ["Lock / unlock", "Ctrl+L", () => UI.toggleLock()]] },
  { name: "Science", items: [
    ["Panel letters A, B, C… on selection", "", () => BC.science.panelLetters()],
    ["Calibrated scale bar on image…", "", () => BC.science.calibratedScaleBar()], null,
    ["Make selection one colour…", "", () => UI.tintSelection()],
    ["Colour-blind check (greyscale preview)", "", () => UI.greyPreview()], null,
    ["Figure credits", "", () => UI.showTab("credits")]] },
  { name: "View", items: [
    ["Zoom to fit", "Ctrl+0", () => ed.fit()], ["Actual size (100%)", "Ctrl+1", () => ed.actual()],
    ["Zoom in", "Ctrl++", () => ed.setZoom(ed.zoom() * 1.25)], ["Zoom out", "Ctrl+−", () => ed.setZoom(ed.zoom() / 1.25)], null,
    ["Grid (5 mm)", "", () => { $("#optGrid").click(); }], ["Smart guides", "", () => { $("#optSnap").click(); }],
    ["Live background", "", () => { $("#optBg").click(); }]] },
  { name: "AI", items: [["Draft a figure from a description…", "", () => BC.app.aiDialog()], ["Claude connection…", "", () => BC.app.claudeStatus()]] },
  { name: "Help", items: [["Keyboard shortcuts", "?", () => UI.help()], ["About icon licences", "", () => UI.showTab("credits")]] },
];
UI.buildMenus = function () {
  const nav = $("#menus");
  nav.innerHTML = UI.menus().map((m, i) => `<div class="menu" data-i="${i}"><button>${m.name}</button></div>`).join("");
  let openEl = null;
  const close = () => { if (openEl) { openEl.classList.remove("open"); openEl.querySelector(".menu-pop")?.remove(); openEl = null; } };
  const open = (el) => {
    close();
    const m = UI.menus()[+el.dataset.i];
    const pop = document.createElement("div"); pop.className = "menu-pop";
    pop.innerHTML = m.items.map((it, j) => it ? `<button data-j="${j}"><span>${esc(it[0])}</span><kbd>${esc(K(it[1]))}</kbd></button>` : "<hr>").join("");
    pop.onclick = (e) => { const b = e.target.closest("[data-j]"); if (!b) return; close(); m.items[+b.dataset.j][2](); };
    el.appendChild(pop); el.classList.add("open"); openEl = el;
  };
  nav.addEventListener("click", (e) => { const el = e.target.closest(".menu"); if (!el || e.target.closest(".menu-pop")) return; openEl === el ? close() : open(el); });
  nav.addEventListener("mouseover", (e) => { const el = e.target.closest(".menu"); if (openEl && el && el !== openEl) open(el); });
  document.addEventListener("mousedown", (e) => { if (!e.target.closest?.("#menus")) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
};

// ---------------- side panel ----------------
UI.tab = "library"; UI.autoStyle = true;
UI.showTab = function (t) {
  UI.tab = t;
  $$("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
  $$(".tab-body").forEach((b) => b.classList.toggle("hidden", b.id !== "tab-" + t));
  if (t === "credits") UI.renderCredits(); if (t === "layers") UI.renderLayers(); if (t === "style") UI.renderStyle();
};
UI.buildPanel = function () {
  $("#tabs").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) UI.showTab(b.dataset.tab); };
  // resizer
  $("#resizer").addEventListener("pointerdown", (e) => {
    e.preventDefault(); const move = (ev) => { $("#panel").style.width = Math.max(260, Math.min(innerWidth * 0.6, innerWidth - ev.clientX)) + "px"; ed.resize(); };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); }; addEventListener("pointermove", move); addEventListener("pointerup", up);
  });
  // library
  const q = $("#libQ"); let tmr;
  const rerun = () => { clearTimeout(tmr); tmr = setTimeout(() => UI.searchLib(true), 180); };
  q.oninput = rerun; $("#libSource").onchange = () => { UI.fillCats(); rerun(); }; $("#libCat").onchange = rerun; $("#libFree").onchange = rerun;
  $("#libMore").onclick = () => UI.searchLib(false);
  $("#quickShapes").innerHTML = [["Cell", "cell"], ["DNA", "dna"], ["Receptor", "receptor"], ["Channel", "channel"], ["Vesicle", "vesicle"], ["Ligand", "ligand"]]
    .map(([n, f]) => `<button data-q="${f}">+ ${n}</button>`).join("");
  $("#quickShapes").onclick = (e) => { const b = e.target.closest("[data-q]"); if (b) BC.science.place(BC.science[b.dataset.q]()); };
  // templates
  const tplHtml = BC.templates.list.map((t) => `<button class="tpl" data-tpl="${t.id}"><div class="art">${UI.tplArt(t.id)}</div><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></button>`).join("");
  $("#panelTemplates").innerHTML = tplHtml; $("#homeTemplates").innerHTML = tplHtml;
  for (const g of [$("#panelTemplates"), $("#homeTemplates")]) g.onclick = (e) => { const b = e.target.closest("[data-tpl]"); if (b) BC.app.fromTemplate(b.dataset.tpl, g.id === "panelTemplates"); };
};

// tiny schematic art for template cards
UI.tplArt = function (id) {
  const s = (inner) => `<svg viewBox="0 0 120 50" fill="none" stroke-width="1.6" stroke-linecap="round">${inner}</svg>`;
  return s({
    pathway: '<path d="M4 14h112" stroke="#e8a33d" stroke-width="4" stroke-dasharray="2 2"/><rect x="40" y="20" width="22" height="7" rx="2" fill="#d0ebff" stroke="#1b2b3a"/><rect x="40" y="31" width="22" height="7" rx="2" fill="#d0ebff" stroke="#1b2b3a"/><ellipse cx="88" cy="40" rx="22" ry="8" fill="#e5dbff" stroke="#7048e8"/><path d="M51 27v4" stroke="#1b2b3a"/><path d="M74 24l-11 9" stroke="#c92a2a"/>',
    timeline: '<path d="M8 30h104" stroke="#1b2b3a"/><path d="M20 27v6M45 27v6M70 27v6M95 27v6" stroke="#1b2b3a"/><circle cx="20" cy="17" r="5" fill="#ced4da"/><rect x="40" y="12" width="10" height="8" fill="#ffd8a8"/><rect x="45" y="36" width="25" height="2" fill="#E69F00" stroke="none"/>',
    mice: '<ellipse cx="18" cy="15" rx="7" ry="4" fill="#dee2e6"/><ellipse cx="34" cy="15" rx="7" ry="4" fill="#dee2e6"/><ellipse cx="18" cy="35" rx="7" ry="4" fill="#dee2e6"/><ellipse cx="34" cy="35" rx="7" ry="4" fill="#dee2e6"/><path d="M45 25h15" stroke="#1b2b3a"/><rect x="66" y="8" width="44" height="9" rx="2" fill="#fff4e6" stroke="#1b2b3a"/><rect x="66" y="21" width="44" height="9" rx="2" fill="#fff4e6" stroke="#1b2b3a"/><rect x="66" y="34" width="44" height="9" rx="2" fill="#fff4e6" stroke="#1b2b3a"/>',
    cell: '<ellipse cx="45" cy="25" rx="34" ry="21" fill="#fde9dc" stroke="#d9906a"/><ellipse cx="48" cy="21" rx="11" ry="8" fill="#c9d7f8" stroke="#5b74b8"/><ellipse cx="27" cy="30" rx="5" ry="2.4" fill="#f6b3a6"/><path d="M86 12h26M86 25h26M86 38h26" stroke="#495057" stroke-width="1"/>',
    abstract: '<rect x="6" y="8" width="30" height="34" rx="3" fill="#e7f5ff"/><rect x="45" y="8" width="30" height="34" rx="3" fill="#fff9db"/><rect x="84" y="8" width="30" height="34" rx="3" fill="#ebfbee"/><path d="M37 25h7M76 25h7" stroke="#1b2b3a"/>',
    blot: '<rect x="14" y="10" width="76" height="8" fill="#f1f3f5"/><rect x="14" y="22" width="76" height="8" fill="#f1f3f5"/><rect x="14" y="34" width="76" height="8" fill="#f1f3f5"/><g fill="#333" stroke="none"><ellipse cx="22" cy="14" rx="5" ry="1.6"/><ellipse cx="35" cy="14" rx="5" ry="1.6"/><ellipse cx="48" cy="26" rx="5" ry="1.6"/><ellipse cx="61" cy="26" rx="5" ry="1.6"/><ellipse cx="22" cy="38" rx="5" ry="1.6"/><ellipse cx="35" cy="38" rx="5" ry="1.6"/><ellipse cx="48" cy="38" rx="5" ry="1.6"/><ellipse cx="61" cy="38" rx="5" ry="1.6"/><ellipse cx="74" cy="38" rx="5" ry="1.6"/></g>',
    progeria: '<rect x="2" y="3" width="116" height="20" rx="3" fill="#fff0f6" stroke="none"/><rect x="2" y="27" width="116" height="20" rx="3" fill="#edf6ff" stroke="none"/><g stroke="none"><rect x="6" y="11" width="16" height="3" rx="1.5" fill="#c2255c"/><rect x="6" y="35" width="16" height="3" rx="1.5" fill="#1864ab"/></g><ellipse cx="40" cy="13" rx="8" ry="5.5" fill="#f4f1ff" stroke="#9775fa" stroke-width="1"/><ellipse cx="62" cy="13" rx="8" ry="5.5" fill="#f4f1ff" stroke="#9775fa" stroke-width="1"/><ellipse cx="40" cy="37" rx="8" ry="5.5" fill="#f4f1ff" stroke="#9775fa" stroke-width="1"/><ellipse cx="62" cy="37" rx="8" ry="5.5" fill="#f4f1ff" stroke="#9775fa" stroke-width="1"/><g fill="#e64980" stroke="none"><circle cx="56" cy="9" r="1.3"/><circle cx="60" cy="8" r="1.3"/><circle cx="64" cy="8" r="1.3"/><circle cx="68" cy="10" r="1.3"/><circle cx="69" cy="15" r="1.3"/><circle cx="64" cy="18" r="1.3"/><circle cx="58" cy="18" r="1.3"/><circle cx="55" cy="14" r="1.3"/><circle cx="36" cy="9" r="1.2"/><circle cx="45" cy="10" r="1.2"/><circle cx="43" cy="17" r="1.2"/></g><g fill="#339af0" stroke="none"><circle cx="36" cy="33" r="1.2"/><circle cx="45" cy="34" r="1.2"/><circle cx="43" cy="41" r="1.2"/><circle cx="58" cy="33" r="1.2"/><circle cx="67" cy="38" r="1.2"/></g><circle cx="94" cy="13" r="8.5" fill="#fff4e6" stroke="#e9d3bb" stroke-width="1"/><path d="M94 7a6 6 0 1 1-6 6" fill="none" stroke="#ff8787" stroke-width="2.4"/><circle cx="94" cy="13" r="3.4" fill="#fff" stroke="none"/><circle cx="94" cy="37" r="8.5" fill="#fff4e6" stroke="#e9d3bb" stroke-width="1"/><circle cx="94" cy="37" r="6" fill="none" stroke="#ff8787" stroke-width="2.4"/><circle cx="94" cy="37" r="3.4" fill="#fff" stroke="none"/>',
    grid: '<g stroke="#adb5bd" stroke-dasharray="3 2" fill="#f8f9fa"><rect x="6" y="5" width="33" height="18"/><rect x="44" y="5" width="33" height="18"/><rect x="82" y="5" width="33" height="18"/><rect x="6" y="27" width="33" height="18"/><rect x="44" y="27" width="33" height="18"/><rect x="82" y="27" width="33" height="18"/></g><g fill="#000" stroke="none" font-size="7" font-family="Arial" font-weight="bold"><text x="8" y="12">A</text><text x="46" y="12">B</text><text x="84" y="12">C</text></g>',
  }[id] || "");
};

// ---------------- library ----------------
UI.lib = { offset: 0, total: 0 };
UI.fillCats = async function () {
  const cats = UI._cats || (UI._cats = await fetch("/api/library/categories").then((r) => r.json()).catch(() => []));
  const src = $("#libSource").value, cur = $("#libCat").value;
  const list = cats.filter((c) => !src || c.source === src);
  const names = [...new Set(list.map((c) => c.category))].sort();
  $("#libCat").innerHTML = `<option value="">All categories</option>` + names.map((n) => `<option ${n === cur ? "selected" : ""}>${esc(n)}</option>`).join("");
};
UI.searchLib = async function (reset) {
  if (reset) { UI.lib.offset = 0; $("#libGrid").innerHTML = ""; }
  const p = new URLSearchParams({ q: $("#libQ").value, source: $("#libSource").value, category: $("#libCat").value,
    license: $("#libFree").checked ? "free" : "", offset: UI.lib.offset, limit: 120 });
  const r = await fetch("/api/library/search?" + p).then((x) => x.json()).catch(() => ({ total: 0, icons: [] }));
  UI.lib.total = r.total; UI.lib.offset += r.icons.length;
  UI.libMeta = UI.libMeta || new Map();
  const frag = document.createDocumentFragment();
  for (const ic of r.icons) {
    UI.libMeta.set(ic.id, ic);
    const d = document.createElement("div");
    d.className = "icon-tile"; d.draggable = true; d.dataset.id = ic.id;
    d.title = `${ic.name}\n${ic.category} · ${ic.source}\n${ic.author} · ${ic.license}\nClick to add, or drag onto the figure`;
    d.innerHTML = `<img loading="lazy" decoding="async" src="${BC.iconUrl(ic.id)}" alt=""><span>${esc(ic.name)}</span><span class="lic">${esc(ic.license)}</span>`;
    frag.appendChild(d);
  }
  $("#libGrid").appendChild(frag);
  $("#libStatus").textContent = r.total ? `${r.total.toLocaleString()} icons${$("#libQ").value ? ` for “${$("#libQ").value}”` : ""}` : "No icons match. Try another word, or use the shapes above.";
  $("#libMore").classList.toggle("hidden", UI.lib.offset >= UI.lib.total);
};
UI.bindLibraryGrid = function () {
  const grid = $("#libGrid");
  grid.addEventListener("click", (e) => { const t = e.target.closest(".icon-tile"); if (t) BC.science.insertIcon(UI.libMeta.get(t.dataset.id)); });
  grid.addEventListener("dragstart", (e) => { const t = e.target.closest(".icon-tile"); if (t) e.dataTransfer.setData("text/bc-icon", t.dataset.id); });
};
UI.libraryState = async function () {
  const st = await fetch("/api/library/status").then((r) => r.json()).catch(() => null);
  if (!st) return;
  const p = st.progress, banner = $("#libBanner");
  if (st.ready && p.state !== "running") {
    banner.classList.add("hidden");
    BC.libVersion = st.version || "";
    if (!UI._libLoaded) { UI._libLoaded = true; UI.fillCats(); UI.searchLib(true); }
    $("#libQ").placeholder = `Search ${st.count.toLocaleString()} icons: mouse, nucleus, receptor…`;
    return;
  }
  const pct = p.total ? Math.round((100 * p.done) / p.total) : 0;
  const msg = p.state === "error" ? `Icon library download failed: ${esc(p.error)}. <button class="small" id="libRetry">Try again</button>`
    : `<span class="spinner"></span>Preparing the free icon library (first launch only, needs internet): ${esc(p.step || "starting")}… <div class="bar"><i style="width:${pct}%"></i></div>`;
  banner.innerHTML = msg; banner.classList.remove("hidden");
  $("#libStatus").innerHTML = p.state === "error" ? msg : `<span class="spinner"></span>Icon library: ${esc(p.step || "starting")} (${pct}%). Shapes, text, arrows and science tools work meanwhile.`;
  $("#libRetry")?.addEventListener("click", () => UI.post("/api/library/build", {}).then(() => setTimeout(UI.libraryState, 500)));
  if (p.state !== "error") setTimeout(UI.libraryState, 1500);
};

// ---------------- style panel ----------------
const swatchRow = (cols, attr) => `<div class="swatches">${cols.map((c) => `<button class="sw" style="background:${c}" data-${attr}="${c}" title="${c}"></button>`).join("")}</div>`;
const hex = (c) => { try { return c && c !== "none" && c !== "transparent" ? "#" + new fabric.Color(c).toHex() : "#ffffff"; } catch { return "#ffffff"; } };
UI.renderStyle = function () {
  const box = $("#tab-style"); if (!box) return;
  const sel = ed.selected();
  const pal = Object.entries(BC.palettes).map(([n, c]) => `<div class="pal-name">${esc(n)}</div>${swatchRow(c, "pal")}`).join("");
  if (!sel.length) {
    box.innerHTML = `<div class="sec"><h4>Artboard</h4><div class="grid2">
        <label class="field">Width (mm)<input type="number" id="abW" value="${ed.doc.width_mm}"></label>
        <label class="field">Height (mm)<input type="number" id="abH" value="${ed.doc.height_mm}"></label>
        <label class="field">Background<input type="color" id="abBg" value="${hex(ed.doc.background)}"></label>
        <label class="field">&nbsp;<button id="abTransp" class="small">Transparent</button></label></div></div>
      <div class="sec"><h4>Defaults for new objects</h4><div class="grid2">
        <label class="field">Text font<select id="defFont">${["Arial", "Helvetica", "Helvetica Neue", "Myriad Pro", "Times New Roman", "Georgia", "Courier New"].map((f) => `<option ${f === BC.style.font ? "selected" : ""}>${f}</option>`).join("")}</select></label>
        <label class="field">Text size (pt)<input type="number" id="defPt" value="${BC.style.fontPt}" step="0.5" min="4"></label>
        <label class="field">Line width (pt)<input type="number" id="defLw" value="${(BC.style.strokeWidth / PT).toFixed(2)}" step="0.25" min="0.1"></label></div></div>
      <div class="sec"><h4>Palettes</h4><p class="muted small">Click a colour to use it as the fill for new shapes.</p>${pal}</div>
      <p class="empty-note">Select something on the figure to style it.</p>`;
    $("#abW").onchange = $("#abH").onchange = () => ed.setArtboard(+$("#abW").value || ed.doc.width_mm, +$("#abH").value || ed.doc.height_mm);
    $("#abBg").oninput = (e) => ed.setArtboard(ed.doc.width_mm, ed.doc.height_mm, e.target.value);
    $("#abTransp").onclick = () => ed.setArtboard(ed.doc.width_mm, ed.doc.height_mm, "transparent");
    $("#defFont").onchange = (e) => (BC.style.font = e.target.value);
    $("#defPt").onchange = (e) => (BC.style.fontPt = +e.target.value || 8);
    $("#defLw").onchange = (e) => (BC.style.strokeWidth = (+e.target.value || 0.9) * PT);
    box.onclick = (e) => { const s = e.target.closest("[data-pal]"); if (s) { BC.style.fill = s.dataset.pal; $("#defFill").value = s.dataset.pal; UI.toast(`New shapes will use ${s.dataset.pal}`); } };
    return;
  }
  const o = sel[0], a = ed.canvas.getActiveObject();
  const r = a.getBoundingRect(true, true);
  const isText = sel.every((x) => x.type === "i-text" || x.type === "text" || x.type === "textbox");
  const isIcon = sel.length === 1 && (o.bcType === "icon" || o.type === "group");
  const isArrow = sel.every((x) => x.type === "bcArrow");
  const colors = isIcon ? BC.science.colorsOf(o) : [];
  box.innerHTML = `
    <div class="sec"><h4>${esc(sel.length > 1 ? `${sel.length} objects` : (o.bcName || o.iconName || o.type))}</h4>
      <div class="grid4">
        <label class="field">X mm<input type="number" step="0.5" id="pX" value="${(r.left / PXMM).toFixed(1)}"></label>
        <label class="field">Y mm<input type="number" step="0.5" id="pY" value="${(r.top / PXMM).toFixed(1)}"></label>
        <label class="field">W mm<input type="number" step="0.5" id="pW" value="${(r.width / PXMM).toFixed(1)}"></label>
        <label class="field">H mm<input type="number" step="0.5" id="pH" value="${(r.height / PXMM).toFixed(1)}"></label>
        <label class="field">Rotate °<input type="number" step="1" id="pR" value="${Math.round(a.angle || 0)}"></label>
        <label class="field">Opacity<input type="number" step="5" min="0" max="100" id="pO" value="${Math.round((o.opacity ?? 1) * 100)}"></label>
      </div></div>
    ${!isIcon && !isArrow ? `<div class="sec"><h4>Fill & line</h4><div class="grid2">
        <label class="field">Fill<span class="row"><input type="color" id="pFill" value="${hex(o.fill)}"><button class="small" id="pNoFill">none</button></span></label>
        <label class="field">Line<span class="row"><input type="color" id="pStroke" value="${hex(o.stroke)}"><button class="small" id="pNoStroke">none</button></span></label>
        <label class="field">Line width (pt)<input type="number" step="0.25" min="0" id="pSW" value="${((o.strokeWidth || 0) / PT).toFixed(2)}"></label>
        <label class="field">Dash<select id="pDash"><option value="">solid</option><option value="d" ${o.strokeDashArray ? "selected" : ""}>dashed</option></select></label>
        ${o.type === "rect" ? `<label class="field">Corner radius (mm)<input type="number" step="0.5" min="0" id="pRx" value="${((o.rx || 0) / PXMM).toFixed(1)}"></label>` : ""}
      </div></div>` : ""}
    ${isArrow ? `<div class="sec"><h4>Arrow</h4><div class="grid2">
        <label class="field">Meaning<select id="pArrow">${[["activate", "→ activates"], ["inhibit", "⊣ inhibits"], ["dashed", "⇢ indirect"], ["dashed-inhibit", "┄⊣ indirect inhibit"], ["both", "↔ both ways"], ["plain", "— plain"]].map(([v, n]) => `<option value="${v}" ${o.arrowStyle === v ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="field">Colour<input type="color" id="pAColor" value="${hex(o.stroke)}"></label>
        <label class="field">Width (pt)<input type="number" step="0.25" min="0.25" id="pAW" value="${(o.strokeWidth / PT).toFixed(2)}"></label>
        <label class="field">Head (mm)<input type="number" step="0.25" min="0.5" id="pAH" value="${(o.headSize / PXMM).toFixed(2)}"></label></div></div>` : ""}
    ${isText ? `<div class="sec"><h4>Text</h4><div class="grid2">
        <label class="field">Font<select id="tFont">${["Arial", "Helvetica", "Helvetica Neue", "Verdana", "Trebuchet MS", "Times New Roman", "Georgia", "Courier New"].map((f) => `<option ${f === o.fontFamily ? "selected" : ""}>${f}</option>`).join("")}</select></label>
        <label class="field">Size (pt)<input type="number" step="0.5" min="3" id="tSize" value="${(o.fontSize * (o.scaleY || 1) / PT).toFixed(1)}"></label>
        <label class="field">Colour<input type="color" id="tColor" value="${hex(o.fill)}"></label>
        <label class="field">Style<span class="btnrow"><button id="tB" class="small"><b>B</b></button><button id="tI" class="small"><i>I</i></button><button id="tSub" class="small" title="Subscript selected characters">x₂</button><button id="tSup" class="small" title="Superscript selected characters">x²</button></span></label>
        <label class="field">Align<select id="tAlign">${["left", "center", "right"].map((v) => `<option ${o.textAlign === v ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      </div><div class="btnrow" style="margin-top:6px">${["α", "β", "γ", "δ", "κ", "µ", "°", "±", "×", "→", "⊣", "Δ", "≤", "≥"].map((c) => `<button class="small" data-ins="${c}">${c}</button>`).join("")}</div></div>` : ""}
    ${isIcon ? `<div class="sec"><h4>Recolour</h4><p class="muted small">Change any colour in this ${o.bcType === "icon" ? "icon" : "group"}; every part using it follows.</p>
        <div class="swatches">${colors.map((c) => `<label title="${c}" style="display:inline-flex"><input type="color" value="${c}" data-from="${c}"></label>`).join("")}</div>
        <div class="row" style="margin-top:6px"><span class="small muted">Whole icon:</span>${swatchRow(BC.palettes["Okabe–Ito (colour-blind safe)"].slice(1), "tint")}</div>
        ${o.iconId ? `<p class="small muted" style="margin-top:8px">${esc(o.iconName)} · ${esc(o.iconAuthor)} · <b>${esc(o.iconLicense)}</b> (${esc(o.iconSource)})</p>` : ""}</div>` : ""}
    <div class="sec"><h4>Arrange</h4><div class="btnrow">
        <button data-al="left">⇤ left</button><button data-al="hcenter">↔ centre</button><button data-al="right">right ⇥</button>
        <button data-al="top">⤒ top</button><button data-al="vcenter">↕ middle</button><button data-al="bottom">bottom ⤓</button>
        <button data-al="hdist">distribute ↔</button><button data-al="vdist">distribute ↕</button></div>
      <div class="btnrow" style="margin-top:6px"><button data-ord="front">to front</button><button data-ord="forward">forward</button><button data-ord="backward">backward</button><button data-ord="back">to back</button>
        <button id="pGroup">${a.type === "group" ? "ungroup" : "group"}</button><button id="pFlipX">flip ↔</button><button id="pFlipY">flip ↕</button><button id="pDup">duplicate</button><button id="pDel" style="color:var(--danger)">delete</button></div>
      <p class="muted small" style="margin-top:6px">${sel.length === 1 ? "Single objects align to the artboard; several align to each other." : ""}</p></div>
    ${!isIcon ? `<div class="sec"><h4>Palettes</h4>${pal}</div>` : ""}`;
  const num = (id) => +$("#" + id).value;
  const commit = () => { a.setCoords(); ed.canvas.requestRenderAll(); ed.commitSoon(); };
  $("#pX").onchange = () => { const b = a.getBoundingRect(true, true); a.set({ left: a.left + num("pX") * PXMM - b.left }); commit(); };
  $("#pY").onchange = () => { const b = a.getBoundingRect(true, true); a.set({ top: a.top + num("pY") * PXMM - b.top }); commit(); };
  $("#pW").onchange = () => { const b = a.getBoundingRect(true, true); const k = (num("pW") * PXMM) / b.width; if (k > 0) a.set({ scaleX: a.scaleX * k, scaleY: a.lockUniScaling || $("#pW") ? a.scaleY * k : a.scaleY }); if (a.type === "bcArrow") ed.bakeArrow(a); commit(); UI.renderStyle(); };
  $("#pH").onchange = () => { const b = a.getBoundingRect(true, true); const k = (num("pH") * PXMM) / b.height; if (k > 0) a.set({ scaleY: a.scaleY * k, scaleX: a.scaleX * k }); if (a.type === "bcArrow") ed.bakeArrow(a); commit(); UI.renderStyle(); };
  $("#pR").onchange = () => { a.rotate(num("pR")); commit(); };
  $("#pO").onchange = () => { for (const x of sel) x.set({ opacity: Math.max(0, Math.min(1, num("pO") / 100)) }); commit(); };
  const each = (fn) => { for (const x of sel) fn(x); commit(); };
  $("#pFill") && ($("#pFill").oninput = (e) => each((x) => x.set({ fill: e.target.value })));
  $("#pNoFill") && ($("#pNoFill").onclick = () => each((x) => x.set({ fill: null })));
  $("#pStroke") && ($("#pStroke").oninput = (e) => each((x) => x.set({ stroke: e.target.value })));
  $("#pNoStroke") && ($("#pNoStroke").onclick = () => each((x) => x.set({ stroke: null })));
  $("#pSW") && ($("#pSW").onchange = (e) => each((x) => x.set({ strokeWidth: (+e.target.value || 0) * PT, strokeUniform: true })));
  $("#pDash") && ($("#pDash").onchange = (e) => each((x) => x.set({ strokeDashArray: e.target.value ? [x.strokeWidth * 3 || 4, x.strokeWidth * 2 || 3] : null })));
  $("#pRx") && ($("#pRx").onchange = (e) => each((x) => x.set({ rx: +e.target.value * PXMM, ry: +e.target.value * PXMM })));
  $("#pArrow") && ($("#pArrow").onchange = (e) => each((x) => x.setStyle(e.target.value)));
  $("#pAColor") && ($("#pAColor").oninput = (e) => each((x) => x.set({ stroke: e.target.value })));
  $("#pAW") && ($("#pAW").onchange = (e) => each((x) => { x.set({ strokeWidth: (+e.target.value || 1) * PT }); x._applyDash(); }));
  $("#pAH") && ($("#pAH").onchange = (e) => each((x) => x.set({ headSize: (+e.target.value || 2) * PXMM })));
  if (isText) {
    $("#tFont").onchange = (e) => each((x) => x.set({ fontFamily: e.target.value }));
    $("#tSize").onchange = (e) => each((x) => x.set({ fontSize: (+e.target.value || 8) * PT / (x.scaleY || 1) }));
    $("#tColor").oninput = (e) => each((x) => x.set({ fill: e.target.value }));
    $("#tAlign").onchange = (e) => each((x) => x.set({ textAlign: e.target.value }));
    $("#tB").onclick = () => each((x) => x.set({ fontWeight: x.fontWeight === "bold" ? "normal" : "bold" }));
    $("#tI").onclick = () => each((x) => x.set({ fontStyle: x.fontStyle === "italic" ? "normal" : "italic" }));
    const script = (kind) => { const t = ed.canvas.getActiveObject(); if (!t || !t.isEditing || t.selectionStart === t.selectionEnd) return UI.toast("Double-click the text and select characters first."); kind === "sub" ? t.setSubscript(t.selectionStart, t.selectionEnd) : t.setSuperscript(t.selectionStart, t.selectionEnd); commit(); };
    $("#tSub").onclick = () => script("sub"); $("#tSup").onclick = () => script("sup");
  }
  box.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.al) ed.align(b.dataset.al); if (b.dataset.ord) ed.order(b.dataset.ord);
    if (b.dataset.tint) BC.science.tint(o, b.dataset.tint);
    if (b.dataset.pal) each((x) => x.type === "bcArrow" || x.type === "line" ? x.set({ stroke: b.dataset.pal }) : x.set({ fill: b.dataset.pal }));
    if (b.dataset.ins) { const t = ed.canvas.getActiveObject(); if (t && t.isEditing) { t.insertChars(b.dataset.ins); commit(); } else if (t && t.text != null) { t.set({ text: t.text + b.dataset.ins }); commit(); } }
    if (b.id === "pGroup") a.type === "group" ? ed.ungroup() : ed.group();
    if (b.id === "pFlipX") ed.flip("x"); if (b.id === "pFlipY") ed.flip("y"); if (b.id === "pDup") ed.duplicate(); if (b.id === "pDel") ed.remove();
  };
  $$("[data-from]", box).forEach((inp) => (inp.oninput = (e) => { BC.science.recolor(o, inp.dataset.from, e.target.value); inp.dataset.from = e.target.value.toLowerCase(); }));
};

// ---------------- layers ----------------
UI.renderLayers = function () {
  const box = $("#layers"); if (!box || UI.tab !== "layers") return;
  const objs = ed.objects().slice().reverse(), sel = new Set(ed.selected());
  box.innerHTML = objs.length ? objs.map((o, i) => `<div class="layer ${sel.has(o) ? "sel" : ""} ${o.visible === false ? "hiddenL" : ""}" data-i="${objs.length - 1 - i}">
      <button data-act="vis" title="Show / hide">${o.visible === false ? "◌" : "◉"}</button>
      <button data-act="lock" title="Lock / unlock">${o.bcLocked ? "🔒" : "🔓"}</button>
      <span class="nm" title="Double-click to rename">${esc(o.bcName || o.iconName || (o.text ? `“${o.text.slice(0, 24)}”` : o.type))}</span>
      <span class="ty">${esc(o.bcType || o.type)}</span></div>`).join("") : `<p class="empty-note">Nothing on the figure yet.</p>`;
  box.onclick = (e) => {
    const row = e.target.closest(".layer"); if (!row) return;
    const o = ed.objects()[+row.dataset.i];
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "vis") { o.visible = o.visible === false; ed.canvas.discardActiveObject(); ed.canvas.requestRenderAll(); ed.commit(); return; }
    if (act === "lock") { ed.setLocked(o, !o.bcLocked); ed.canvas.discardActiveObject(); ed.canvas.requestRenderAll(); ed.commit(); return; }
    if (o.bcLocked || o.visible === false) return;
    ed.canvas.setActiveObject(o); ed.canvas.requestRenderAll();
  };
  box.ondblclick = (e) => {
    const row = e.target.closest(".layer"); if (!row) return;
    const o = ed.objects()[+row.dataset.i], n = prompt("Layer name:", o.bcName || "");
    if (n != null) { o.bcName = n.slice(0, 80); ed.commit(); }
  };
};

// ---------------- credits ----------------
UI.renderCredits = async function () {
  const box = $("#tab-credits");
  const ids = [...new Set(ed.canvas.getObjects().flatMap(function walk(o) { return [o.iconId, ...(o._objects || []).flatMap(walk)]; }).filter(Boolean))];
  if (!ids.length) { box.innerHTML = `<p class="empty-note">No library icons on this figure yet. Shapes, text and the science tools need no credit.</p>`; return; }
  const r = await UI.post("/api/library/credits", { ids }).catch(() => ({ lines: [] }));
  const need = r.lines.filter((l) => l.needs_credit);
  const legend = need.length ? "Illustrations include icons from " + need.map((l) => l.text).join("; ") + "." : "";
  box.innerHTML = `<div class="sec"><h4>Icons on this figure (${ids.length})</h4>${r.lines.map((l) => `<div class="credit">${esc(l.text)} <div class="lic">${esc(l.license)}${l.needs_credit ? " · credit required" : " · no credit required"}${l.share_alike ? " · share-alike" : ""}</div></div>`).join("")}</div>
    <div class="sec"><h4>Text for the figure legend</h4>${legend ? `<textarea class="legend" id="legendText">${esc(legend)}</textarea><div class="row"><button class="small" id="copyLegend">Copy</button></div>` : `<p class="muted small">Every icon here is CC0 / MIT / BSD: no credit needed (it is still kind to mention Bioicons).</p>`}
      ${r.lines.some((l) => l.share_alike) ? `<p class="small" style="color:var(--amber)">Some icons are CC BY-SA: the figure may need to be shared under the same licence. Check the journal's policy, or replace them.</p>` : ""}</div>`;
  $("#copyLegend")?.addEventListener("click", () => navigator.clipboard.writeText($("#legendText").value).then(() => UI.toast("Legend text copied")));
};

// ---------------- misc commands ----------------
UI.selectAll = function () {
  const objs = ed.objects().filter((o) => o.selectable !== false && o.visible !== false);
  if (!objs.length) return; ed.canvas.discardActiveObject();
  ed.canvas.setActiveObject(new fabric.ActiveSelection(objs, { canvas: ed.canvas })); ed.canvas.requestRenderAll();
};
UI.toggleLock = function () {
  const sel = ed.selected();
  if (sel.length) { sel.forEach((o) => ed.setLocked(o, true)); ed.canvas.discardActiveObject(); UI.toast("Locked. Unlock it in the Layers tab."); }
  else { ed.objects().filter((o) => o.bcLocked).forEach((o) => ed.setLocked(o, false)); UI.toast("Unlocked everything"); }
  ed.canvas.requestRenderAll(); ed.commit();
};
UI.tintSelection = function () {
  const sel = ed.selected(); if (!sel.length) return UI.toast("Select an icon or group first.");
  const c = prompt("Colour (hex), e.g. #0072B2:", "#0072B2"); if (!c) return;
  sel.forEach((o) => BC.science.tint(o, c));
};
UI.greyPreview = function () {
  const ws = $("#workspace"); const on = ws.style.filter;
  ws.style.filter = on ? "" : "grayscale(1)";
  UI.toast(on ? "Colour view restored" : "Greyscale preview: can every element still be told apart? Click again to return.");
};
UI.help = function () {
  const rows = [["V", "Select"], ["H or hold Space", "Pan"], ["T", "Text"], ["R / O", "Box / ellipse (⇧ = square / circle)"], ["L / A", "Line / pathway arrow (⇧ = 45°)"],
    ["P", "Pen: click for corners, drag for curves, click the first point to close, double-click or Enter to finish"], ["B", "Freehand"], ["M", "Lipid bilayer: drag along the membrane's path"], ["S", "Scale bar"],
    [K("Ctrl+Z / Ctrl+Shift+Z"), "Undo / redo"], [K("Ctrl+C / V / X / D"), "Copy / paste / cut / duplicate"], [K("Ctrl+G / Ctrl+Shift+G"), "Group / ungroup"],
    [K("Ctrl+] / Ctrl+["), "Forward / backward (⇧ = to front / back)"], ["Arrow keys", "Nudge 0.5 mm (⇧ = 5 mm)"], [K("Ctrl+0 / Ctrl+1"), "Fit / actual size"],
    ["Pinch or " + K("Ctrl+") + "scroll", "Zoom"], [K("Ctrl+E"), "Export"], ["Double-click text", "Edit it"], ["Right-click", "Context menu"]];
  $("#keysTable").innerHTML = rows.map(([k, v]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(v)}</td></tr>`).join("");
  $("#helpDlg").showModal();
};

// ---------------- context menu ----------------
UI.bindContextMenu = function () {
  const m = $("#ctxMenu");
  ed.canvas.on("mouse:down", (opt) => {
    if (opt.e.button !== 2) { m.classList.add("hidden"); return; }
    if (opt.target && !ed.selected().includes(opt.target) && opt.target.selectable !== false) ed.canvas.setActiveObject(opt.target);
    else if (!opt.target || opt.target.bcArtboard || opt.target.selectable === false) { ed.canvas.discardActiveObject(); ed.canvas.requestRenderAll(); }
    const has = ed.selected().length > 0;
    const items = has ? [["Duplicate", () => ed.duplicate()], ["Copy", () => ed.copy()], ["Delete", () => ed.remove()], null, ["Bring to front", () => ed.order("front")], ["Send to back", () => ed.order("back")],
      [ed.canvas.getActiveObject()?.type === "group" ? "Ungroup" : "Group", () => (ed.canvas.getActiveObject()?.type === "group" ? ed.ungroup() : ed.group())], ["Lock", () => UI.toggleLock()], null, ["Style…", () => UI.showTab("style")]]
      : [["Paste", () => ed.paste()], ["Select all", () => UI.selectAll()], ["Artboard size…", () => BC.app.sizeDialog()]];
    m.innerHTML = items.map((it, i) => it ? `<button data-i="${i}">${esc(it[0])}</button>` : "<hr>").join("");
    m.onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) { m.classList.add("hidden"); items[+b.dataset.i][1](); } };
    m.style.left = opt.e.clientX + "px"; m.style.top = opt.e.clientY + "px"; m.classList.remove("hidden");
  });
  // a click elsewhere closes it; the right-click that opened it also bubbles here, so leave that one alone
  document.addEventListener("mousedown", (e) => {
    if (e.button === 2 && e.target.closest?.(".canvas-container")) return;
    if (!e.target.closest?.("#ctxMenu")) m.classList.add("hidden");
  });
  addEventListener("blur", () => m.classList.add("hidden"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") m.classList.add("hidden"); });
};

// ---------------- keyboard ----------------
UI.bindKeys = function () {
  addEventListener("keydown", (e) => {
    if (document.body.classList.contains("at-home")) return;
    if (document.querySelector("dialog[open]")) return;
    const typing = e.target.closest?.("input, textarea, select, [contenteditable=true]") || ed.canvas.getActiveObject()?.isEditing;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && k === "s") { e.preventDefault(); return BC.app.saveNow(true); }
    if (mod && k === "e") { e.preventDefault(); return BC.app.exportDialog(); }
    if (typing) { if (e.key === "Escape" && ed.canvas.getActiveObject()?.isEditing) ed.canvas.getActiveObject().exitEditing(); return; }
    if (mod && k === "z") { e.preventDefault(); return e.shiftKey ? ed.doRedo() : ed.doUndo(); }
    if (mod && k === "y") { e.preventDefault(); return ed.doRedo(); }
    if (mod && k === "c") { e.preventDefault(); return ed.copy(); }
    if (mod && k === "x") { e.preventDefault(); return ed.cut(); }
    if (mod && k === "v") { if (ed.clip) { e.preventDefault(); ed.paste(); } return; }      // otherwise the paste event imports images
    if (mod && k === "d") { e.preventDefault(); return ed.duplicate(); }
    if (mod && k === "a") { e.preventDefault(); return UI.selectAll(); }
    if (mod && k === "g") { e.preventDefault(); return e.shiftKey ? ed.ungroup() : ed.group(); }
    if (mod && k === "l") { e.preventDefault(); return UI.toggleLock(); }
    if (mod && k === "i") { e.preventDefault(); return BC.app.pickImport(); }
    if (mod && k === "n") { e.preventDefault(); return BC.app.newFigure(); }
    if (mod && e.key === "]") { e.preventDefault(); return ed.order(e.shiftKey ? "front" : "forward"); }
    if (mod && e.key === "[") { e.preventDefault(); return ed.order(e.shiftKey ? "back" : "backward"); }
    if (mod && k === "0") { e.preventDefault(); return ed.fit(); }
    if (mod && k === "1") { e.preventDefault(); return ed.actual(); }
    if (mod && (e.key === "=" || e.key === "+")) { e.preventDefault(); return ed.setZoom(ed.zoom() * 1.25); }
    if (mod && e.key === "-") { e.preventDefault(); return ed.setZoom(ed.zoom() / 1.25); }
    if (mod) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); return ed.remove(); }
    if (e.key === "Escape") { if (ed.tool === "pen") ed.finishPen(true); ed.setTool("select"); ed.canvas.discardActiveObject(); ed.canvas.requestRenderAll(); return; }
    if (e.key === "Enter" && ed.tool === "pen") return ed.finishPen(true);
    if (e.key === " ") { e.preventDefault(); if (!ed.spaceDown) { ed.spaceDown = true; ed.canvas.defaultCursor = "grab"; } return; }
    const step = (e.shiftKey ? 5 : 0.5) * PXMM;
    if (e.key === "ArrowLeft") { e.preventDefault(); return ed.nudge(-step, 0); }
    if (e.key === "ArrowRight") { e.preventDefault(); return ed.nudge(step, 0); }
    if (e.key === "ArrowUp") { e.preventDefault(); return ed.nudge(0, -step); }
    if (e.key === "ArrowDown") { e.preventDefault(); return ed.nudge(0, step); }
    if (e.key === "+" || e.key === "=") return ed.setZoom(ed.zoom() * 1.25);
    if (e.key === "-") return ed.setZoom(ed.zoom() / 1.25);
    if (e.key === "?") return UI.help();
    const t = { v: "select", h: "hand", t: "text", r: "rect", o: "ellipse", l: "line", a: "arrow", p: "pen", b: "pencil", m: "membrane", s: "scalebar" }[k];
    if (t) ed.setTool(t);
  });
  addEventListener("keyup", (e) => { if (e.key === " ") { ed.spaceDown = false; ed.canvas.defaultCursor = ed.tool === "hand" ? "grab" : "default"; } });
};
