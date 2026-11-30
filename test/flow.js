// The flow hover, light and dark, on every page of the window: every flow control clips its fill inside its own box,
// the fill starts at the pointer and grows to cover the control, the timing is --flow-in .7s / --flow-out .45s, and once
// filled the label reads at 3:1 or better against it.  Run: xvfb-run -a npx electron test/flow.js --no-sandbox
const fs = require('fs'), path = require('path');
const LOGF = '/tmp/ycl-flow.log'; try { fs.unlinkSync(LOGF); } catch {}
let fails = 0; const log = m => { console.log(m); fs.appendFileSync(LOGF, m + '\n'); };
const ok = (c, m) => { log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
process.env.YCL_NO_FILMS = '1';
const { app, main } = require('./boot.js');
const { nativeTheme } = require('electron');
setTimeout(() => { log('TIMEOUT'); app.exit(1); }, 280000);
const PROBE = `(() => {
  const lum = c => { const m = c.match(/[\\d.]+/g); if (!m) return 1; const [r, g, b] = m.slice(0, 3).map(v => { v = +v / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  window.__flowProbe = (el) => { const cs = getComputedStyle(el), bs = getComputedStyle(el, '::before'), r = el.getBoundingClientRect();
    const fd = parseFloat(el.style.getPropertyValue('--fd')) || 0, fx = parseFloat(el.style.getPropertyValue('--fx')), fy = parseFloat(el.style.getPropertyValue('--fy'));
    const need = 2 * Math.hypot(Math.max(fx, r.width - fx), Math.max(fy, r.height - fy));
    return { clip: cs.overflow === 'hidden' || cs.overflowX === 'hidden', iso: cs.isolation === 'isolate' || cs.position !== 'static', bt: bs.transform, covers: fd >= need - 1, contrast: ratio(cs.color, bs.backgroundColor), text: (el.textContent || el.title || '').trim().slice(0, 24), inT: getComputedStyle(document.documentElement).getPropertyValue('--flow-in').trim(), outT: getComputedStyle(document.documentElement).getPropertyValue('--flow-out').trim() }; };
})()`;
async function hoverAll(w, sel, tag, limit = 16) {
  const js = c => w.webContents.executeJavaScript(c);
  await js(PROBE); await js(`document.querySelectorAll('[data-fp]').forEach(e=>e.removeAttribute('data-fp'))`);
  const pts = await js(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e=>{const r=e.getBoundingClientRect();return r.width>8&&r.height>8&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&getComputedStyle(e).visibility!=='hidden'&&!e.classList.contains('on')&&!e.classList.contains('sel')&&!e.disabled}).slice(0,${limit}).map((e,i)=>{e.dataset.fp=i;const r=e.getBoundingClientRect();return [i,Math.round(r.left+3),Math.round(r.top+r.height/2),Math.round(r.left+r.width/2)]})`);
  let bad = [], n = 0, rest = true, timing = true;
  for (const [i, x0, y, xc] of pts) {
    const r0 = await js(`__flowProbe(document.querySelector('[data-fp="${i}"]'))`);
    if (!/matrix\(0, 0, 0, 0|none/.test(r0.bt)) rest = false;
    w.webContents.sendInputEvent({ type: 'mouseMove', x: x0, y }); await wait(30); w.webContents.sendInputEvent({ type: 'mouseMove', x: xc, y }); await wait(900);
    const r = await js(`__flowProbe(document.querySelector('[data-fp="${i}"]'))`); n++;
    if (r.inT !== '.7s' || r.outT !== '.45s') timing = false;
    if (!r.clip || !r.iso || !r.covers || r.contrast < 3) bad.push(`${r.text || '#' + i} (clip ${r.clip}, covers ${r.covers}, ${r.contrast.toFixed(2)}:1)`);
    w.webContents.sendInputEvent({ type: 'mouseMove', x: 2, y: 2 }); await wait(60);
  }
  ok(n > 0 && bad.length === 0, `${tag}: ${n} flow controls clip their fill, cover from the pointer and read at 3:1 or better${bad.length ? ': ' + bad.slice(0, 4).join('; ') : ''}`);
  ok(rest, `${tag}: at rest no fill shows`); ok(timing, `${tag}: the flow runs in over .7s and out over .45s`);
}
app.whenReady().then(async () => {
  try {
    const w = await (async () => { for (let i = 0; i < 100; i++) { if (main.mainWin && !main.mainWin.webContents.isLoading()) return main.mainWin; await wait(100); } })();
    const js = c => w.webContents.executeJavaScript(c);
    w.setSize(1280, 860); await wait(800);
    await js('__ycl.scanJunk()'); for (let i = 0; i < 100 && !(await js('!!__ycl.J')); i++) await wait(100);
    await js('__ycl.scanLens()'); for (let i = 0; i < 100 && !(await js('!!__ycl.L')); i++) await wait(100);
    await js('__ycl.scanDupes()'); for (let i = 0; i < 100 && !(await js('!!__ycl.D')); i++) await wait(100);
    for (const theme of ['light', 'dark']) {
      nativeTheme.themeSource = theme; await wait(500);
      for (const s of ['home', 'smart', 'lens', 'dupes', 'tidy', 'login', 'settings']) { await js(`__ycl.go(${JSON.stringify(s)})`); await wait(900); await hoverAll(w, '.page.on .flow, nav .flow', `${theme} ${s}`); }
      // the sheet
      js(`__ycl.sheet({ title: 'Empty the Trash?', body: 'x', ok: 'Empty Trash', danger: true })`); await wait(700); await hoverAll(w, '#sbox .flow', `${theme} sheet`); await js('__ycl.closeSheet(false)'); await wait(300);
    }
  } catch (e) { ok(false, 'crashed: ' + e.stack); }
  log(fails ? `FAILED ${fails}` : 'ALL PASS'); app.exit(fails ? 1 : 0);
});
