/* Live background: an out-of-focus microscopy field — cells drifting with soft membranes and nuclei.
 * Bright on the home page, dim behind the editor; paused when hidden, off with "reduce motion" or the status-bar toggle. */
(() => {
  const cv = document.getElementById("bgfx");
  const ctx = cv.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, cells = [], on = !reduce, last = 0, t0 = performance.now();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const hues = [[0, 113, 227], [175, 82, 222], [52, 199, 89], [90, 200, 250]];   // soft stained cells on a bright field

  function resize() {
    const dpr = 1;   // the field is out of focus anyway; 1x keeps it cheap on Retina screens
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(34, (W * H) / 52000));
    cells = Array.from({ length: n }, () => ({
      x: rnd(0, W), y: rnd(0, H), r: rnd(26, 70), vx: rnd(-6, 6), vy: rnd(-4, 4), ph: rnd(0, 6.28), w: rnd(0.15, 0.35),
      focus: rnd(0, 1), c: hues[Math.floor(Math.random() * hues.length)], lobes: Array.from({ length: 7 }, () => rnd(0.86, 1.12)),
    }));
  }
  // Each cell is drawn and blurred once into its own small image; a frame only moves and gently "breathes" those
  // images, so the animation costs almost nothing (blurring every cell every frame made the editor lag).
  function sprite(c) {
    const blur = 2 + c.focus * 10, pad = blur * 3 + 6, R = c.r * 1.2;
    const size = Math.ceil((R + pad) * 2), cv2 = document.createElement("canvas");
    cv2.width = cv2.height = size;
    const dark = document.documentElement.dataset.theme === "dark";
    const g = cv2.getContext("2d"), cx = size / 2, cy = size / 2, a = (0.05 + (1 - c.focus) * 0.07) * (dark ? 1.25 : 1), [r, gg, b] = c.c;
    g.filter = `blur(${blur}px)`;
    g.beginPath();
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const ang = (i / n) * Math.PI * 2, k = c.lobes[i % 7] * 0.5 + c.lobes[(i + 3) % 7] * 0.5;
      const x = cx + Math.cos(ang) * c.r * k * 1.12, y = cy + Math.sin(ang) * c.r * k * 0.9;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
    g.fillStyle = `rgba(${r},${gg},${b},${a})`; g.fill();
    g.lineWidth = 2; g.strokeStyle = `rgba(${r},${gg},${b},${a * 1.6})`; g.stroke();
    g.beginPath();                                              // nucleus
    g.ellipse(cx + c.r * 0.12, cy - c.r * 0.05, c.r * 0.36, c.r * 0.3, c.ph, 0, Math.PI * 2);
    const k = dark ? 60 : -30;   // nuclei: darker on a light field, lighter on a dark one
    g.fillStyle = `rgba(${Math.min(255, Math.max(0, r + k))},${Math.min(255, Math.max(0, gg + k))},${Math.min(255, Math.max(0, b + k))},${a * 1.4})`; g.fill();
    return cv2;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (!on || document.hidden || now - last < 40) return;          // ~25 fps is plenty for drifting cells
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const t = (now - t0) / 1000;
    const home = document.body.classList.contains("at-home");
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = home ? 0.7 : 0.3;
    for (const c of cells) {
      c.x += c.vx * dt; c.y += c.vy * dt;
      if (c.x < -100) c.x = W + 100; if (c.x > W + 100) c.x = -100; if (c.y < -100) c.y = H + 100; if (c.y > H + 100) c.y = -100;
      const img = c.img || (c.img = sprite(c));
      const k = 1 + 0.035 * Math.sin(t * c.w + c.ph), w = img.width * k, h = img.height * (2 - k);
      ctx.drawImage(img, c.x - w / 2, c.y - h / 2, w, h);
    }
    ctx.globalAlpha = 1;
  }
  BC_bg = { set(v) { on = v && !reduce; if (!on) ctx.clearRect(0, 0, W, H); }, get on() { return on; } };
  addEventListener("resize", resize);
  addEventListener("themechange", () => cells.forEach((c) => (c.img = null)));   // redraw the cells for the new theme
  resize(); requestAnimationFrame(frame);
})();
var BC_bg;
