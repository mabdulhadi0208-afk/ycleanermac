// Live UI updates, end to end: the real app (test/boot.js) against a local HTTP server that stands in for the ui-live
// release. A new interface is downloaded and verified; the open window keeps its page until it is hidden, then reloads
// onto it; Settings, About says "Interface n (live)"; "Use the built-in interface" switches back and forth; a broken
// bundle is marked bad and every window comes back on the built-in interface. Never touches the network.
// Run: xvfb-run -a npx electron test/liveui-e2e.js --no-sandbox   (writes /tmp/ycl-liveui.log)
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), { execFileSync } = require('child_process');
const LOGF = '/tmp/ycl-liveui.log'; try { fs.unlinkSync(LOGF); } catch {}
let fails = 0; const log = m => { console.log(m); fs.appendFileSync(LOGF, m + '\n'); };
const ok = (c, m) => { log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = await fn(); if (v) return v; } catch {} await wait(100); } return null; };
const ROOT = path.join(__dirname, '..');
const Live = require('../lib/liveui.js');

const PK = fs.mkdtempSync(path.join(os.tmpdir(), 'ycl-live-pack-'));
function bundle(n, change) {
  const out = path.join(PK, String(n)); execFileSync(process.execPath, [path.join(ROOT, 'scripts/liveui-pack.js'), String(n), out], { stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
  const m = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')); const files = Live.readZip(fs.readFileSync(path.join(out, m.zip)));
  for (const [k, fn] of Object.entries(change)) files.set(k, Buffer.from(fn(files.get(k).toString('utf8'))));
  const zip = Live.writeZip([...files.entries()]); return { zip, manifest: { ...m, sha256: Live.sha256(zip), size: zip.length } };
}
let serve = {};
const srv = http.createServer((req, res) => { const m = /\/releases\/download\/ui-live\/(.+)$/.exec(req.url); const b = m && serve[m[1]]; if (!b) { res.writeHead(404); return res.end(); } res.writeHead(200); res.end(b); });
srv.listen(0, '127.0.0.1');
process.env.YCL_NO_FILMS = '1';
process.env.YCL_LIVEUI_RETRY = '250'; process.env.YCL_LIVEUI_NUDGE = '1e9';   // 1.1.2: the idle rule's clocks, shortened below

srv.once('listening', () => {
  process.env.YCL_LIVEUI_BASE = 'http://127.0.0.1:' + srv.address().port;
  const { app, main } = require('./boot.js');
  setTimeout(() => { log('TIMEOUT'); app.exit(1); }, 150000);
  app.whenReady().then(async () => {
    try {
      const w = await until(() => main.mainWin && !main.mainWin.webContents.isLoading() && main.mainWin);
      const Lv = main.Live; const url = () => w.webContents.getURL(); const js = c => w.webContents.executeJavaScript(c);
      ok(!!w && !!Lv && !Lv.info().live && Lv.info().network && url().includes(encodeURI(ROOT.replace(/\\/g, '/'))), 'the window opens on the built-in interface, with only the fake release to ask');

      const A = bundle(5, { 'ui/index.html': s => s.replace('<head>', '<head><meta name="live-test" content="5">') });
      serve = { 'manifest.json': JSON.stringify({ ...A.manifest, sha256: '0'.repeat(64) }), 'ui-5.zip': A.zip };
      let res = await Lv.check('test'); ok(!res.ok && !Lv.info().live && !Lv.isStale(w), `a bundle that fails its hash changes nothing (${res.why})`);

      serve = { 'manifest.json': JSON.stringify(A.manifest), 'ui-5.zip': A.zip };
      res = await Lv.check('test'); ok(res.ok && Lv.info().n === 5 && fs.existsSync(path.join(Lv.dir, '5', 'ui', 'index.html')), 'interface 5 is downloaded, verified and unpacked to userData/ui/5');
      await wait(1200); ok(!/\/ui\/5\//.test(url()) && Lv.isStale(w), 'the open window keeps its page while you use it');
      w.hide();
      ok(!!(await until(() => /\/ui\/5\/ui\/index\.html/.test(url()), 8000)), 'hidden, it reloads quietly onto interface 5');
      w.showInactive();
      ok(!!(await until(() => js('!!document.querySelector(\'meta[name="live-test"][content="5"]\') && document.querySelectorAll("nav button").length >= 6'))), 'the new page runs and draws its sections');
      ok(!!(await until(() => js('document.fonts.load("16px Geist").then(l => l.length > 0)'))), 'the fonts resolve from the bundle (../fonts)');
      ok(await js('new Promise(r => { const i = document.querySelector(".brand img"); if (i.complete) r(i.naturalWidth > 0); else { i.onload = () => r(true); i.onerror = () => r(false); } })'), 'the icon resolves from the bundle (../build/icon.png)');
      await js('__ycl.go("settings")');
      ok(!!(await until(() => js('document.querySelector("#liveL").textContent === "Interface 5 (live)" && !!document.querySelector("#liveBuiltIn")'))), 'Settings, About says "Interface 5 (live)" and offers the built-in interface');

      await js('document.querySelector("#liveBuiltIn").click()');
      ok(!!(await until(() => !/\/ui\/5\//.test(url()) && /s=settings/.test(url()))), 'Use the built-in interface reloads the window from the app, on Settings');
      ok(!!(await until(() => js('document.querySelector("#liveL").textContent === "Built-in interface (chosen)" && !!document.querySelector("#liveOn")'))), 'Settings then offers live interface updates again');
      await until(() => js('document.querySelector("#liveOn").click(), true'));
      ok(!!(await until(() => /\/ui\/5\//.test(url()) && Lv.info().live)), 'and live interface updates come back on');


      // a broken bundle: the window's script and the What's new film throw on load
      const B = bundle(6, { 'ui/app.js': s => 'throw new Error("broken live bundle");\n' + s, 'ui/whatsnew.js': s => 'throw new Error("broken live bundle");\n' + s });
      serve = { 'manifest.json': JSON.stringify(B.manifest), 'ui-6.zip': B.zip };
      res = await Lv.check('test'); ok(res.ok && Lv.info().n === 6, 'a broken interface 6 downloads (its hash is fine)');
      w.hide(); ok(!!(await until(() => /\/ui\/6\//.test(url()), 8000)), 'the hidden window reloads on it');
      main.playWhatsNew('test');
      ok(!!(await until(() => Lv.info().bad.includes(6), 12000)), 'its uncaught errors in the first 10 s (twice) mark it bad');
      ok(!Lv.info().live && Lv.root() === ROOT, 'the built-in interface is back');
      ok(!!(await until(() => !/\/ui\/6\//.test(url()) && url().includes('index.html'), 8000)), 'the window reloads on the built-in interface at once');
      w.showInactive(); ok(!!(await until(() => js('document.querySelectorAll("nav button").length >= 6'))), 'and draws its sections again');
      const wn = main.wnWin; ok(!wn || wn.isDestroyed() || !!(await until(() => !/\/ui\/6\//.test(wn.webContents.getURL()))), 'the film comes back on the built-in interface too');
      const st = JSON.parse(fs.readFileSync(path.join(Lv.dir, 'live.json'), 'utf8'));
      ok(st.bad.includes(6) && st.active === 0, 'the bad mark is saved for the next launch');
      res = await Lv.check('again'); ok(!res.ok && res.why === 'older', 'the bad bundle is not taken again');

      // 1.1.2: the window on screen moves onto a new interface once it has had no input for 60 s (test: 1.5 s) and nothing
      // scans, cleans or asks, on the same screen and scroll, without its entrances
      w.showInactive(); await until(() => js('!!window.__ycl && document.querySelectorAll("nav button").length >= 6'));
      await js('__ycl.go("tidy"), true'); await wait(300);
      const S7 = bundle(7, { 'ui/index.html': s => s.replace('<head>', '<head><meta name="live-test" content="7">') });
      main.holdWork(1);   // a clean is running
      serve = { 'manifest.json': JSON.stringify(S7.manifest), 'ui-7.zip': S7.zip };
      res = await Lv.check('test'); ok(res.ok && Lv.info().n === 7 && Lv.isStale(w) && w.isVisible(), 'interface 7 arrives while the window is on screen');
      process.env.YCL_LIVEUI_IDLE = '1500'; main.refreshLive('test');
      await wait(2400); ok(!/\/ui\/7\//.test(url()), 'idle, but a clean is running: the window keeps its page');
      main.holdWork(-1);
      await js('__ycl.sheet({ title: "Move 3 items to the Trash?", body: "x" }), true'); await wait(200);
      ok(await js('__ycl.busy') === true, 'the page says it is busy while a sheet asks something');
      await wait(2000); ok(!/\/ui\/7\//.test(url()), 'nor while a sheet is open');
      await js('__ycl.closeSheet(false), true');
      process.env.YCL_LIVEUI_IDLE = '600000'; await wait(800);
      ok(!/\/ui\/7\//.test(url()), 'nor while it has had input in the last 60 s');
      const t7 = Date.now(); process.env.YCL_LIVEUI_IDLE = '1500'; main.refreshLive('test');   // (the 10 minute wait just set is a test artifact)
      ok(!!(await until(() => /\/ui\/7\/ui\/index\.html/.test(url()), 8000)), `with no input for a while and nothing running, it reloads onto interface 7 (${Date.now() - t7} ms)`);
      ok(/s=tidy/.test(url()) && /live=1/.test(url()) && !!(await until(() => js('__ycl.route === "tidy" && document.querySelector("#p-tidy").classList.contains("on") && !!document.querySelector(\'meta[name="live-test"][content="7"]\')'))), 'on the same screen it was on (Tidy Mac), from the new interface');
      ok(w.isVisible(), 'the window stayed on screen');
      process.env.YCL_LIVEUI_IDLE = '';
    } catch (e) { ok(false, 'crashed: ' + (e.stack || e)); }
    srv.close(); try { fs.rmSync(PK, { recursive: true, force: true }); } catch {}
    log(fails ? `liveui-e2e: ${fails} failed` : 'liveui-e2e: all passed');
    app.exit(fails ? 1 : 0);
  });
});
