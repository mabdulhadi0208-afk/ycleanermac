/* yCleaner's springs (Lumen's jelly, toned down), shared by every page (window.Spring) and the unit tests (require).
   Frame-rate independent: a spring integrates the real time between requestAnimationFrame timestamps in fixed sub-steps
   of at most 1/480 s, so the motion is the same at 60, 120, 144 or 240 Hz, only smoother, and nothing assumes a frame
   length. One shared loop runs only while a spring moves and stops the moment every spring has settled. Motion off (or
   prefers-reduced-motion) jumps straight to the end. Only transform and opacity are ever driven. */
(function (root) {
  'use strict';
  const SPRINGS = {
    jelly: { k: 300, c: 22 },    // zeta 0.64: a whisper of overshoot, for lifts and reveals
    calm: { k: 240, c: 25.5 },   // zeta 0.82
    pop: { k: 420, c: 24 },      // zeta 0.59: checks and chips landing
    ring: { k: 90, c: 16 },      // zeta 0.84: the storage ring and the freed headline, slow and sure
  };
  const H = 1 / 480;
  function step(sp, t, dt, cfg) {
    dt = Math.min(0.1, Math.max(0, dt));
    const n = Math.max(1, Math.ceil(dt / H)), h = dt / n;
    for (let i = 0; i < n; i++) { const a = -cfg.k * (sp.v - t) - cfg.c * sp.vel; sp.vel += a * h; sp.v += sp.vel * h; }
    const eps = 0.0006 * Math.max(1, Math.abs(t));
    if (Math.abs(sp.v - t) < eps && Math.abs(sp.vel) < eps * 12) { sp.v = t; sp.vel = 0; return false; }
    return true;
  }
  function simulate(cfg, v0, t, fps, ms) {
    const sp = { v: v0, vel: 0 }, dt = 1 / fps, out = []; let tt = 0, settle = null;
    while (tt < ms / 1000) { const m = step(sp, t, dt, cfg); tt += dt; out.push([tt, sp.v]); if (!m && settle == null) settle = tt * 1000; }
    return { end: sp.v, settleMs: settle, path: out };
  }
  // a CSS linear() easing that traces the spring, for Web Animations (transform and opacity on the compositor)
  function easing(cfg, n) {
    n = n || 40; const r = simulate(cfg || SPRINGS.pop, 0, 1, 120, 2500), end = (r.settleMs || 900) / 1000, pts = [];
    for (let i = 0; i <= n; i++) { const t = end * i / n, p = r.path.find(q => q[0] >= t) || r.path[r.path.length - 1]; pts.push(i === n ? 1 : p[1]); }
    return { css: `linear(${pts.map(x => +x.toFixed(4)).join(', ')})`, ms: Math.round(end * 1000) };
  }
  const active = new Set(); let raf = 0, last = 0, motion = true;
  const stats = { frames: 0, work: [], loops: 0 };
  function tick(ts) {
    const t0 = (root.performance || Date).now();
    const dt = last ? (ts - last) / 1000 : 1 / 120; last = ts; stats.frames++;
    for (const s of [...active]) { const moving = step(s.sp, s.target, dt, s.cfg); s.onUpdate && s.onUpdate(s.sp.v); if (!moving) { active.delete(s); s.onRest && s.onRest(s.sp.v); } }
    stats.work.push((root.performance || Date).now() - t0); if (stats.work.length > 2000) stats.work.shift();
    if (active.size) raf = root.requestAnimationFrame(tick); else { raf = 0; last = 0; }
  }
  class Spring {
    constructor(v, cfg, onUpdate) { this.sp = { v: v || 0, vel: 0 }; this.target = v || 0; this.cfg = typeof cfg === 'string' ? SPRINGS[cfg] : cfg || SPRINGS.calm; this.onUpdate = onUpdate; this.onRest = null; }
    get value() { return this.sp.v; }
    to(t) { this.target = t; if (!motion) return this.set(t); if (this.sp.v === t && !this.sp.vel) { this.onUpdate && this.onUpdate(t); return this; } active.add(this); if (!raf) { stats.loops++; raf = root.requestAnimationFrame(tick); } return this; }
    set(t) { this.target = t; this.sp.v = t; this.sp.vel = 0; active.delete(this); this.onUpdate && this.onUpdate(t); return this; }
  }
  const api = { SPRINGS, step, simulate, easing, Spring, stats, setMotion(v) { motion = !!v; if (!motion) for (const s of [...active]) s.set(s.target); }, get motion() { return motion; }, get running() { return raf !== 0; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.Spring = api; root.Mag = api; }
})(typeof window !== 'undefined' ? window : globalThis);
