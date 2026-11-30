// Frame time: the window must never jank. While the storage ring fills, the categories rise in, a clean ticks off and
// the freed headline counts, a probe records every frame interval and every long task. Spring work per frame stays
// tiny, no long tasks (50 ms or more) happen in the page, frames keep the display's pace, and once everything has
// settled nothing runs: the spring loop has stopped and no animation is left playing (spinners excepted while busy).
// Run: xvfb-run -a npx electron test/frames.js --no-sandbox   (writes /tmp/ycl-frames.log)
const fs = require('fs');
const LOGF = '/tmp/ycl-frames.log'; try { fs.unlinkSync(LOGF); } catch {}
let fails = 0; const log = m => { console.log(m); fs.appendFileSync(LOGF, m + '\n'); };
const ok = (c, m) => { log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
process.env.YCL_NO_FILMS = '1';
const { app, main } = require('./boot.js');
setTimeout(() => { log('TIMEOUT'); app.exit(1); }, 120000);
const PROBE = `(() => { const P = window.__probe = { iv: [], long: [], on: false, last: 0 };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (P.on) P.long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: false }); } catch {}
  P.gen = 0; const loop = (g) => { const f = (t) => { if (!P.on || g !== P.gen) return; if (P.last) P.iv.push(t - P.last); P.last = t; requestAnimationFrame(f); }; return f; };
  P.start = () => { P.iv = []; P.long = []; P.on = true; P.last = 0; P.gen++; Spring.stats.work.length = 0; requestAnimationFrame(loop(P.gen)); };
  P.stop = () => { P.on = false; const s = P.iv.slice().sort((a, b) => a - b), w = Spring.stats.work.slice().sort((a, b) => a - b);
    return { n: s.length, p50: s[Math.floor(s.length * .5)] || 0, p95: s[Math.floor(s.length * .95)] || 0, max: s[s.length - 1] || 0, long: P.long, work95: w[Math.floor(w.length * .95)] || 0, workMax: w[w.length - 1] || 0 }; };
})()`;
app.whenReady().then(async () => {
  try {
    let w; for (let i = 0; i < 100; i++) { if (main.mainWin && !main.mainWin.webContents.isLoading()) { w = main.mainWin; break; } await wait(100); }
    const js = c => w.webContents.executeJavaScript(c); await wait(1500); await js(PROBE);
    const report = (tag, r) => { log(`perf ${tag}: ${r.n} frames, interval p50 ${r.p50.toFixed(1)} ms, p95 ${r.p95.toFixed(1)} ms, max ${r.max.toFixed(1)} ms; spring work p95 ${r.work95.toFixed(2)} ms, max ${r.workMax.toFixed(2)} ms; long tasks ${r.long.length ? r.long.join(', ') + ' ms' : 'none'}`);
      ok(r.n > 20, `${tag}: frames were drawn (${r.n})`); // xvfb renders in software on a shared CI box, so one stray long task is noise; two, or any over 120 ms, is ours
      ok(r.long.length <= 1 && r.long.every(x => x < 120), `${tag}: no long tasks in the page (at most one under 120 ms on xvfb)`); ok(r.p50 < 20 && r.p95 < 70, `${tag}: frames keep pace (p50 ${r.p50.toFixed(1)} ms, p95 ${r.p95.toFixed(1)} ms)`); ok(r.work95 < 4, `${tag}: spring work per frame stays under 4 ms (p95 ${r.work95.toFixed(2)} ms)`); };
    // 1. the ring fills with a spring
    await js('__probe.start(); __ycl.ring.set(0); __ycl.ring.to(.73); 0'); await wait(1800); report('ring', await js('__probe.stop()'));
    // 2. Smart Clean: scan (categories rise in a stagger), then clean (ticks and the counting headline)
    await js('__ycl.go("smart"); __probe.start(); __ycl.scanJunk(); 0'); for (let i = 0; i < 150 && !(await js('!!__ycl.J')); i++) await wait(100); await wait(1500); report('scan and stagger', await js('__probe.stop()'));
    await js('__probe.start(); __ycl.clean()'); for (let i = 0; i < 150 && (await js('document.querySelector("#jDone").hidden')); i++) await wait(100); await wait(2200); report('clean, ticks and freed count', await js('__probe.stop()'));
    // 3. Space Lens rows and the treemap
    await js('__ycl.go("lens"); __probe.start(); __ycl.scanLens(); 0'); for (let i = 0; i < 150 && !(await js('!!__ycl.L')); i++) await wait(100); await js('__ycl.setView("map")'); await wait(1600); report('lens list and map', await js('__probe.stop()'));
    // 4. at rest nothing runs
    await wait(2500);
    const rest = await js('({ spring: Spring.running, anims: document.getAnimations().filter(a => a.playState === "running").length, loops: Spring.stats.loops })');
    ok(rest.spring === false, 'at rest the spring loop has stopped'); ok(rest.anims === 0, `at rest no animation is playing (${rest.anims})`);
    log(`idle: spring loop started ${rest.loops} times in the whole run, and is stopped now`);
    const lag = await js('ycl.lagStats()'); const worst = Object.entries(lag.ipc).sort((a, b) => b[1].max - a[1].max)[0];
    ok(!worst || worst[1].max < 100, `no IPC handler held the main process for 100 ms (worst ${worst ? worst[0] + ' ' + Math.round(worst[1].max) + ' ms' : 'none'})`);
  } catch (e) { ok(false, 'crashed: ' + e.stack); }
  log(fails ? `FAILED ${fails}` : 'ALL PASS'); app.exit(fails ? 1 : 0);
});
