/* yCleaner, the window: the Clean home (the storage ring), Smart Clean, Space Lens, Duplicates, Tidy Mac, Login Items
   and Settings. Every scan and clean happens in the main process (and its worker); this page only asks, listens to the
   progress, and draws. Motion: Spring (ui/spring.js) for the ring, the headline count and the nav selection; Web
   Animations with a spring easing (transform and opacity) for entrances and staggers. Nothing loops at rest. */
(() => {
'use strict';
const api = window.ycl, Y = window.YCL, F = window.Fmt, SP = window.Spring, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const E = Y.esc, ic = Y.ic;
let S = {}, INFO = {}, motionOn = true;
const reduce = () => !motionOn || matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = SP.easing(SP.SPRINGS.pop, 40), EASE_CALM = SP.easing(SP.SPRINGS.jelly, 40);
document.documentElement.style.setProperty('--sp', EASE.css);
// 1.1.2: a quiet reload onto a new interface (live=1) comes up exactly as the window was: no entrances for its first second
const QUIET = new URLSearchParams(location.search).get('live') === '1'; let quietBoot = QUIET; if (QUIET) setTimeout(() => { quietBoot = false; }, 1000);
const rise = (els, o = {}) => { if (reduce() || quietBoot) return; els.forEach((el, i) => el.animate([{ opacity: 0, transform: `translateY(${o.y || 16}px)` }, { opacity: 1, transform: 'none' }], { duration: o.ms || 640, delay: (o.delay || 0) + i * (o.step || 45), easing: EASE_CALM.css, fill: 'backwards' })); };
const pop = (el, ms = 520) => { if (!reduce()) el.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: ms, easing: EASE.css, fill: 'backwards' }); };

/* ------------------------------------------------------------------ navigation */
const SECTIONS = [['home', 'Clean', 'home'], ['smart', 'Smart Clean', 'sweep'], ['lens', 'Space Lens', 'lens'], ['dupes', 'Duplicates', 'copy'], ['tidy', 'Tidy Mac', 'tidy'], ['login', 'Login Items', 'power'], ['gap'], ['settings', 'Settings', 'gear']];
const nav = $('#nav');
SECTIONS.forEach(([id, label, icon], i) => { if (id === 'gap') { nav.insertAdjacentHTML('beforeend', '<div class="gap"></div>'); return; } nav.insertAdjacentHTML('beforeend', `<button class="flow" data-s="${id}">${ic(icon)}<span>${label}</span>${i < 6 ? `<kbd>${i + 1}</kbd>` : ''}</button>`); });
const ind = $('#ind'); const indY = new SP.Spring(0, 'jelly', v => (ind.style.transform = `translateY(${v.toFixed(2)}px)`));
let current = '';
function go(id, first) {
  if (!$('#p-' + id)) id = 'home';
  if (current === id) return; current = id;
  $$('.page').forEach(p => p.classList.toggle('on', p.id === 'p-' + id));
  $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.s === id));
  const b = $(`nav button[data-s="${id}"]`); const y = b.offsetTop; if (first || reduce()) indY.set(y); else indY.to(y);
  $('#main').scrollTop = 0;
  const pg = $('#p-' + id); if (!first && !reduce()) pg.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: EASE_CALM.css });
  rise([...pg.querySelectorAll('.ph > div:first-child > *, .hero, .tile')], { step: 40, y: 12 });
  if (id === 'tidy') loadTidy(); if (id === 'login') loadLogin(); if (id === 'settings') paintSettings(); if (id === 'home') paintRing();
}
nav.addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (b) go(b.dataset.s); });
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && /^[1-6]$/.test(e.key)) { go(SECTIONS.filter(s => s[0] !== 'gap')[+e.key - 1][0]); e.preventDefault(); } if (e.key === 'Escape') closeSheet(); });
api?.on('go', s => go(s));
$$('.glyph[data-i]').forEach(g => (g.innerHTML = ic(g.dataset.i)));

/* ------------------------------------------------------------------ toast and sheet */
let toastT = 0, toastFn = null;
function toast(text, undoFn) {
  const t = $('#toast'); $('#toastT').textContent = text; toastFn = undoFn || null; $('#toastB').hidden = !undoFn;
  t.classList.add('on'); t.getAnimations().forEach(a => a.cancel());
  t.animate([{ opacity: 0, transform: 'translate(-50%,30px)' }, { opacity: 1, transform: 'translate(-50%,0)' }], { duration: reduce() ? 1 : 560, easing: EASE.css, fill: 'forwards' });
  clearTimeout(toastT); toastT = setTimeout(hideToast, undoFn ? 9000 : 4000);
}
function hideToast() { const t = $('#toast'); t.classList.remove('on'); t.animate([{ opacity: 1, transform: 'translate(-50%,0)' }, { opacity: 0, transform: 'translate(-50%,30px)' }], { duration: reduce() ? 1 : 320, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }); }
$('#toastB').onclick = async () => { const f = toastFn; toastFn = null; hideToast(); if (f) await f(); };
let sheetRes = null;
function sheet({ title, body, pre, ok = 'Continue', danger = false, cancel = 'Cancel' }) {
  $('#sbox').innerHTML = `<h3>${E(title)}</h3><p>${E(body)}</p>${pre ? `<pre>${E(pre)}</pre>` : ''}<div class="sr"><button class="btn flow" data-r="0">${E(cancel)}</button><button class="btn ${danger ? 'dg' : 'pri'} flow" data-r="1">${E(ok)}</button></div>`;
  $('#sheet').classList.add('on'); if (!reduce()) { $('#sbox').animate([{ opacity: 0, transform: 'translateY(18px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: EASE.css }); $('#sheet').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); }
  $('#sbox [data-r="1"]').focus();
  return new Promise(res => { sheetRes = res; });
}
function closeSheet(v) { if (!$('#sheet').classList.contains('on')) return; $('#sheet').classList.remove('on'); const r = sheetRes; sheetRes = null; r && r(!!v); }
$('#sheet').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) closeSheet(b.dataset.r === '1'); else if (e.target.id === 'sheet') closeSheet(false); });

/* ------------------------------------------------------------------ the Clean home: the ring */
const ringSp = new SP.Spring(0, 'ring', v => drawRing(v));
function drawRing(f) {
  f = Math.max(0, Math.min(1, f)); const deg = f * 360;
  $('#arcR').style.transform = `rotate(${Math.min(180, deg).toFixed(2)}deg)`;
  $('#arcL').style.transform = `rotate(${Math.max(0, deg - 180).toFixed(2)}deg)`;
  const d = INFO.disk || {}; const p = F.parts((d.used || 0) * (ringSp.target ? f / ringSp.target : 0));
  $('#usedN').innerHTML = `${p.n}<small>${E(p.unit)}</small>`;
}
function paintRing() {
  const d = INFO.disk || {}; if (!d.total) return;
  $('#usedOf').textContent = 'used of ' + F.size(d.total); $('#lgUsed').textContent = F.size(d.used); $('#lgFree').textContent = F.size(d.free);
  const f = d.used / d.total; if (reduce()) ringSp.set(f); else { ringSp.set(0); ringSp.to(f); }
}
const TILES = [['smart', 'sweep', 'Smart Clean', 'Caches, logs and leftovers'], ['lens', 'lens', 'Space Lens', 'The biggest things in your home'], ['dupes', 'copy', 'Duplicates', 'One of each is plenty'], ['tidy', 'tidy', 'Tidy Mac', 'Hide what you do not need to see'], ['login', 'power', 'Login Items', 'A quieter start']];
$('#tiles').innerHTML = TILES.map(([id, icon, t, s], i) => `<button class="tile flow-none" data-go="${id}">${ic(icon)}<b>${t}</b><small>${s}</small><kbd class="k">${'⌘'}${i + 2}</kbd></button>`).join('');
$('#tiles').addEventListener('click', e => { const t = e.target.closest('[data-go]'); if (t) go(t.dataset.go); });
$('#goTidy').onclick = () => go('tidy');
$('#scanAll').onclick = () => { go('smart'); scanJunk(); };
const hour = new Date().getHours(); $('#hello').textContent = hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

/* ------------------------------------------------------------------ Smart Clean */
let J = null, ticks = {}, skip = new Set(), cleaning = false;
const catById = id => J && J.cats.find(c => c.id === id);
function fdaBanner(state) {
  const el = $('#fda'); el.hidden = state !== 'missing';
  if (state === 'missing') el.innerHTML = `${ic('lock')}<div><b>yCleaner can see more with Full Disk Access</b>Safari, Mail and iOS backups are behind it, so those sizes may read low. Open Privacy and Security, Full Disk Access, and switch on yCleaner. Nothing else changes.</div><button class="btn flow" id="fdaGo">Open System Settings</button>`;
  const b = $('#fdaGo'); if (b) b.onclick = () => api.openFDA();
}
function busy(prefix, on) { $(`#${prefix}Prog`).hidden = !on; $(`#${prefix}Cancel`).hidden = !on; $(`#${prefix}Bar`).parentElement.classList.toggle('busy', on); }
async function scanJunk() {
  if (cleaning) return;
  busy('j', true); $('#jEmpty').hidden = true; $('#jDone').hidden = true; $('#jDock').hidden = true; $('#cats').innerHTML = ''; $('#jScan').textContent = 'Scan again';
  $('#homeProg').classList.add('on'); $('#homeBar').parentElement.classList.add('busy');
  try { J = await api.junkScan(); } catch (e) { J = null; toast('The scan stopped: ' + e.message); }
  busy('j', false); $('#homeProg').classList.remove('on'); $('#homeBar').parentElement.classList.remove('busy');
  if (!J) { $('#jEmpty').hidden = false; return; }
  fdaBanner(J.fda);
  ticks = {}; skip = new Set();
  for (const c of J.cats) ticks[c.id] = c.never || c.kind === 'empty' ? false : (S.ticks && c.id in S.ticks ? S.ticks[c.id] : c.on) && c.size > 0;
  paintCats(); rise($$('#cats .cat'), { step: 55, y: 22 });
  paintFound();
}
const itemsHtml = {};   // a category's item rows are only built when it is opened, so a scan paints in one short frame
function paintCats() {
  $('#cats').innerHTML = J.cats.map(c => {
    const empty = c.kind === 'empty', cmd = c.kind === 'command', n = c.items.length;
    const tag = c.never ? '<span class="tag">Never ticked for you</span>' : cmd ? '<span class="tag">Runs its own tool</span>' : empty ? '<span class="tag">Separate step</span>' : '';
    const items = () => c.items.slice(0, 80).map(it => `<div class="it">${cmd || empty ? '<span></span>' : `<button class="ck small ${skip.has(it.path) ? '' : 'on'}" data-p="${E(it.path)}" title="Include">${checkSvg()}<i></i></button>`}<span title="${E(it.path)}">${E(it.name)} ${it.note ? `<em>${E(it.note)}</em>` : ''}</span><b>${F.size(it.size)}</b><button class="rv" data-rv="${E(it.path)}" title="Reveal in Finder">${ic('reveal')}</button></div>`).join('') + (n > 80 ? `<div class="more">and ${n - 80} more</div>` : '') + (n ? '' : '<div class="more">Nothing here. Clean already.</div>');
    itemsHtml[c.id] = items;
    return `<div class="cat ${ticks[c.id] ? 'on' : ''}" data-c="${c.id}"><div class="ch">${empty ? '<span style="width:22px"></span>' : `<button class="ck ${ticks[c.id] ? 'on' : ''}" data-cat="${c.id}" ${c.size > 0 || cmd ? '' : 'disabled'}>${checkSvg()}<i></i></button>`}<div class="cic">${ic(c.icon)}</div><div class="ct"><b>${E(c.label)}${tag}</b><small>${E(c.desc)}</small></div><div class="csz">${c.size > 0 ? F.size(c.size) : cmd ? 'Ready' : 'Zero KB'}<small>${cmd ? 'when ticked' : F.count(n, 'item')}</small></div><button class="exp" title="Show items">${ic('chev')}</button></div><div class="items"></div></div>`;
  }).join('');
  paintSel();
}
const checkSvg = () => '<svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg>';
function selBytes() { let n = 0; for (const c of J.cats) if (ticks[c.id] && c.kind !== 'empty') for (const it of c.items) if (!skip.has(it.path)) n += it.size || 0; return n; }
function paintSel() {
  if (!J) return; const b = selBytes(), any = J.cats.some(c => ticks[c.id]);
  $('#jDock').hidden = false; $('#jSel').textContent = F.size(b); $('#jClean').disabled = !any || cleaning;
  const tr = catById('trash'); $('#jEmptyTrash').hidden = !tr || !tr.items.length;
}
function paintFound() {
  const old = $('.found'); if (old) old.remove(); if (!J) return;
  const n = J.cats.filter(c => c.kind !== 'empty' && !c.never).reduce((a, c) => a + c.size, 0);
  $('.pitch').insertAdjacentHTML('beforeend', `<div class="found"><b>${F.size(n)}</b><span>of safe junk found.<br>Review it in Smart Clean before anything moves.</span><button class="btn pri flow" data-go2="smart">Review</button></div>`);
  $('.found [data-go2]').onclick = () => go('smart'); rise([$('.found')]);
}
$('#cats').addEventListener('click', e => {
  const ck = e.target.closest('.ck[data-cat]'), sk = e.target.closest('.ck[data-p]'), rv = e.target.closest('[data-rv]'), ex = e.target.closest('.exp');
  if (cleaning) return;
  if (ck) { const id = ck.dataset.cat; ticks[id] = !ticks[id]; ck.classList.toggle('on', ticks[id]); ck.closest('.cat').classList.toggle('on', ticks[id]); api.setSettings({ ticks: { [id]: ticks[id] } }); paintSel(); }
  else if (sk) { const p = sk.dataset.p; if (skip.has(p)) skip.delete(p); else skip.add(p); sk.classList.toggle('on', !skip.has(p)); paintSel(); }
  else if (rv) api.reveal(rv.dataset.rv);
  else if (ex) { const c = ex.closest('.cat'), box = c.querySelector('.items'); if (!box.childElementCount && itemsHtml[c.dataset.c]) box.innerHTML = itemsHtml[c.dataset.c](); c.classList.toggle('open'); if (c.classList.contains('open')) rise([...c.querySelectorAll('.it')].slice(0, 14), { step: 18, y: 6, ms: 380 }); }
});
api?.on('junk:progress', p => { const t = p.phase === 'cat' ? 'Measured ' + (catById(p.cat) || { label: p.cat }).label || p.cat : 'Looking in ' + String(p.dir || '').replace(INFO.home || '', '~'); $('#jNow').textContent = t; $('#jSize').textContent = F.size(p.size) + ' in ' + F.count(p.files, 'file'); $('#homeTxt').textContent = F.size(p.size) + ' looked at'; });
$('#jScan').onclick = scanJunk; $('#jCancel').onclick = () => api.cancel('junk');
$('#jClean').onclick = async () => {
  const cats = J.cats.filter(c => ticks[c.id] && c.kind !== 'empty'); if (!cats.length) return;
  const cmds = cats.filter(c => c.kind === 'command');
  if (cmds.length && !(await sheet({ title: 'Two of these do not use the Trash', body: `${cmds.map(c => c.label).join(' and ')} ${cmds.length === 1 ? 'is' : 'are'} cleared by ${cmds.length === 1 ? 'its' : 'their'} own tool, which removes for good. Everything else goes to the Trash.`, pre: cmds.map(c => c.cmd.join(' ')).join('\n'), ok: 'Clean' }))) return;
  cleaning = true; $('#jClean').disabled = true; $('#jScan').disabled = true;
  const order = cats.map(c => c.id); let shown = 0;
  $$('.cat').forEach(el => el.classList.toggle('cleaning', order.includes(el.dataset.c)));
  const r = await api.junkClean({ cats: order, skip: [...skip] });
  // tick each category off in turn, calmly, after the work is done (the work itself streamed in clean:progress)
  for (const id of order) {
    const el = $(`.cat[data-c="${id}"]`); if (!el) continue; await wait(reduce() ? 0 : 170);
    el.classList.remove('cleaning'); el.classList.add('cleaned');
    const ckEl = el.querySelector('.ck'); const done = document.createElement('div'); done.className = 'cdone'; done.innerHTML = checkSvg() + '<i></i>'; ckEl.replaceWith(done);
    if (!reduce()) { done.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: EASE.css, fill: 'forwards' }); done.querySelector('i').animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 420, delay: 160, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }); }
    else { done.style.opacity = 1; done.style.transform = 'none'; done.querySelector('i').style.transform = 'scaleX(0)'; }
    el.querySelector('.csz').innerHTML = 'Cleaned<small>in the Trash</small>'; Y.sound('tick'); shown++;
  }
  cleaning = false; $('#jScan').disabled = false;
  Y.sound('success'); showFreed(r);
  INFO = await api.info(); paintFoot(); paintRing();
};
function showFreed(r) {
  const el = $('#jDone'); el.hidden = false; $('#jDock').hidden = true;
  const failed = (r.failed || []).length;
  el.innerHTML = `<div><div class="eyebrow">Smart Clean is done</div><div class="freed"><span id="freedN">0</span> <em id="freedU">KB</em></div><p>${r.moved ? `Freed by moving ${F.count(r.moved, 'item')} to the Trash. Put anything back from there, or undo it all right here.` : 'Freed.'}${failed ? ` ${F.count(failed, 'item')} could not move (${E(r.failed[0].why)}).` : ''}</p></div><div class="btns">${r.undo ? '<button class="btn flow" id="jUndo">Undo</button>' : ''}<button class="btn flow" id="jAgain">Scan again</button></div>`;
  rise([el], { y: 26, ms: 800 });
  const P = F.parts(r.freed), steps = new SP.Spring(0, 'ring', v => { $('#freedN').textContent = (P.n < 10 ? v.toFixed(P.n % 1 ? 2 : 0) : P.n < 100 ? v.toFixed(P.n % 1 ? 1 : 0) : Math.round(v)); });
  $('#freedU').textContent = P.unit; if (reduce()) steps.set(P.n); else steps.to(P.n);
  steps.onRest = () => ($('#freedN').textContent = String(P.n));
  if (r.undo) $('#jUndo').onclick = async () => { const n = await api.undo(r.undo); toast(`Put ${F.count(n, 'item')} back where ${n === 1 ? 'it was' : 'they were'}.`); scanJunk(); };
  $('#jAgain').onclick = scanJunk;
}
$('#jEmptyTrash').onclick = async () => {
  const tr = catById('trash'); if (!tr) return;
  if (!(await sheet({ title: 'Empty the Trash?', body: `${F.count(tr.items.length, 'item')} (${F.size(tr.size)}) will be gone for good. This is the one step in yCleaner that cannot be undone.`, ok: 'Empty Trash', danger: true }))) return;
  const r = await api.emptyTrash(true); if (r && r.ok) { Y.sound('success'); toast('The Trash is empty.'); } else toast(r && r.why === 'fda' ? 'macOS needs Full Disk Access to empty the Trash from yCleaner.' : 'Some items could not be removed.');
  scanJunk();
};
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ------------------------------------------------------------------ Space Lens */
let L = null, lensView = 'list', lensStack = [];
async function scanLens(root) {
  busy('l', true); $('#lEmpty').hidden = true; $('#lScan').textContent = 'Scan again';
  const r = await api.lensScan(root).catch(e => (toast('The scan stopped: ' + e.message), null));
  busy('l', false); if (!r) return; L = r;
  if (!lensStack.length || lensStack[lensStack.length - 1] !== r.root) { const i = lensStack.indexOf(r.root); if (i >= 0) lensStack = lensStack.slice(0, i + 1); else lensStack.push(r.root); }
  paintLens(true);
}
function crumbs() {
  const home = INFO.home || ''; const parts = L ? L.root.slice(home.length).split('/').filter(Boolean) : [];
  let acc = home; const out = [`<button class="flow" data-root="${E(home)}">Home</button>`];
  for (const p of parts) { acc += '/' + p; out.push(ic('chev') + `<button class="flow" data-root="${E(acc)}">${E(p)}</button>`); }
  $('#crumbs').innerHTML = L ? out.join('') : '';
}
function paintLens(enter) {
  $('#lens').hidden = false; crumbs();
  const max = Math.max(1, ...L.children.map(c => c.size));
  $('#lRows').innerHTML = L.children.slice(0, 80).map((c, i) => `<div class="lrow ${c.dir && !c.pkg ? 'dir' : ''}" data-i="${i}"><div class="lic">${ic(c.dir && !c.pkg ? 'folder' : 'file')}</div><div class="ln"><b>${E(c.name)}</b><div class="lb"><i style="--w:${(c.size / max).toFixed(4)}"></i></div></div><div class="ls">${F.size(c.size)}</div><div class="la"><button class="ib flow" data-rv="${i}" title="Reveal in Finder">${ic('reveal')}</button>${c.canTrash ? `<button class="ib flow dg" data-tr="${i}" title="Move to Trash">${ic('trash')}</button>` : ''}</div></div>`).join('') || '<div class="none">This folder is empty.</div>';
  const lf = (list, k) => list.length ? list.slice(0, 14).map((f, i) => `<div class="lf"><span title="${E(f.path)}">${E(f.name)}</span><b>${F.size(f.size)}</b><span>${f.canTrash ? `<button class="ib flow dg" data-ftr="${k}:${i}" title="Move to Trash">${ic('trash')}</button>` : ''}<button class="ib flow" data-frv="${k}:${i}" title="Reveal in Finder">${ic('reveal')}</button></span></div>`).join('') : '<div class="none">Nothing here.</div>';
  $('#lTop').innerHTML = lf(L.top, 'top'); $('#lOld').innerHTML = lf(L.old, 'old');
  paintMap();
  if (enter) { rise($$('#lRows .lrow').slice(0, 16), { step: 30, y: 10 }); if (!reduce()) $$('#lRows .lb i').slice(0, 16).forEach((b, i) => b.animate([{ transform: 'scaleX(0)' }, { transform: `scaleX(${b.style.getPropertyValue('--w')})` }], { duration: 900, delay: 120 + i * 30, easing: EASE_CALM.css, fill: 'backwards' })); }
}
// a squarified treemap of the folder's children
function paintMap() {
  const box = $('#tmap'); box.hidden = lensView !== 'map'; $('#lRows').hidden = lensView === 'map'; if (lensView !== 'map' || !L) return;
  const W = box.clientWidth || 700, H = box.clientHeight || 460; const items = L.children.filter(c => c.size > 0).slice(0, 40); const total = items.reduce((n, c) => n + c.size, 0) || 1;
  const rects = []; let x = 0, y = 0, w = W, h = H; let row = [], rest = items.map((c, i) => ({ c, i, a: c.size / total * W * H }));
  const worst = (r, s) => { const sum = r.reduce((n, q) => n + q.a, 0), mx = Math.max(...r.map(q => q.a)), mn = Math.min(...r.map(q => q.a)); return Math.max(s * s * mx / (sum * sum), sum * sum / (s * s * mn)); };
  const lay = (r) => { const sum = r.reduce((n, q) => n + q.a, 0); if (w >= h) { const cw = sum / h; let yy = y; for (const q of r) { const ch = q.a / cw; rects.push({ ...q, x, y: yy, w: cw, h: ch }); yy += ch; } x += cw; w -= cw; } else { const rh = sum / w; let xx = x; for (const q of r) { const cw = q.a / rh; rects.push({ ...q, x: xx, y, w: cw, h: rh }); xx += cw; } y += rh; h -= rh; } };
  while (rest.length) { const s = Math.min(w, h), q = rest[0]; if (!row.length || worst([...row, q], s) <= worst(row, s)) { row.push(q); rest.shift(); } else { lay(row); row = []; } }
  if (row.length) lay(row);
  const tones = ['#1f6b52', '#15130f', '#2b2925', '#5d574c', '#3d5f52', '#857e71'];
  box.innerHTML = rects.map((r, k) => `<div class="tm" data-i="${r.i}" style="left:${r.x.toFixed(1)}px;top:${r.y.toFixed(1)}px;width:${r.w.toFixed(1)}px;height:${r.h.toFixed(1)}px;background:${tones[k % tones.length]}">${r.w > 70 && r.h > 40 ? `<b>${E(r.c.name)}</b><span>${F.size(r.c.size)}</span>` : ''}</div>`).join('');
  if (!reduce()) $$('#tmap .tm').forEach((t, i) => t.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: i * 22, easing: EASE_CALM.css, fill: 'backwards' }));
}
$('#lView').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; lensView = b.dataset.v; $$('#lView button').forEach(x => x.classList.toggle('sel', x === b)); if (L) paintMap(); });
$('#lScan').onclick = () => { lensStack = []; scanLens(INFO.home); }; $('#lCancel').onclick = () => api.cancel('lens');
$('#crumbs').addEventListener('click', e => { const b = e.target.closest('[data-root]'); if (b) scanLens(b.dataset.root); });
async function trashPaths(paths, label) {
  const r = await api.trashItems(paths); if (!r) return;
  if (r.moved) { Y.sound('tick'); toast(`${label || F.count(r.moved, 'item')} moved to the Trash, ${F.size(r.freed)}.`, r.undo ? async () => { const n = await api.undo(r.undo); toast(`Put ${F.count(n, 'item')} back.`); return n; } : null); }
  else toast('That could not move: ' + ((r.failed[0] || {}).why || 'not allowed'));
  return r;
}
$('#lens').addEventListener('click', async e => {
  const rv = e.target.closest('[data-rv]'), tr = e.target.closest('[data-tr]'), frv = e.target.closest('[data-frv]'), ftr = e.target.closest('[data-ftr]'), row = e.target.closest('.lrow.dir'), tm = e.target.closest('.tm');
  const fileOf = s => { const [k, i] = s.split(':'); return L[k][+i]; };
  if (rv) return api.reveal(L.children[+rv.dataset.rv].path);
  if (frv) return api.reveal(fileOf(frv.dataset.frv).path);
  if (tr || ftr) { const it = tr ? L.children[+tr.dataset.tr] : fileOf(ftr.dataset.ftr); if (!(await sheet({ title: `Move ${it.name} to the Trash?`, body: `${F.size(it.size)}. You can put it back from the Trash, or press Undo.`, ok: 'Move to Trash' }))) return; const r = await trashPaths([it.path], it.name); if (r && r.moved) scanLens(L.root); return; }
  if (tm) { const c = L.children[+tm.dataset.i]; if (c.dir && !c.pkg) scanLens(c.path); return; }
  if (row) scanLens(L.children[+row.dataset.i].path);
});
api?.on('lens:progress', p => { $('#lNow').textContent = p.child ? 'Measuring ' + p.child : 'Looking'; $('#lSize').textContent = F.size(p.size) + ' in ' + F.count(p.files, 'file'); });

/* ------------------------------------------------------------------ Duplicates */
let D = null, keep = new Map();
async function scanDupes() {
  busy('d', true); $('#dEmpty').hidden = true; $('#groups').innerHTML = ''; $('#dDock').hidden = true; $('#dScan').textContent = 'Search again';
  D = await api.dupesScan().catch(e => (toast('The search stopped: ' + e.message), null)); busy('d', false); if (!D) return;
  keep = new Map(D.groups.map((g, i) => [i, g.keep])); paintDupes(true);
}
function paintDupes(enter) {
  if (!D.groups.length) { $('#dEmpty').hidden = false; $('#dEmpty h3').textContent = 'No duplicates'; $('#dEmpty p').textContent = `Looked at ${F.count(D.files, 'file')}. Every one is one of a kind.`; $('#dDock').hidden = true; return; }
  $('#groups').innerHTML = D.groups.slice(0, 200).map((g, i) => `<div class="grp" data-g="${i}"><div class="gh"><b>${E(g.files[0].name)}</b><small>${g.files.length} copies of</small><span>${F.size(g.size)}</span></div>${g.files.map((f, j) => `<div class="gf ${keep.get(i) === f.path ? 'keep' : ''}" data-f="${j}"><button class="rad" title="Keep this one"></button><span title="${E(f.path)}">${E(f.path.replace(INFO.home, '~'))}</span><em>${keep.get(i) === f.path ? (j === 0 ? 'Newest, kept' : 'Kept') : F.ago(f.mtime)}</em><button class="ib flow" data-rv="${E(f.path)}" title="Reveal in Finder">${ic('reveal')}</button></div>`).join('')}</div>`).join('');
  const extra = D.groups.reduce((n, g) => n + g.wasted, 0); $('#dDock').hidden = false; $('#dSel').textContent = F.size(extra);
  if (enter) rise($$('#groups .grp').slice(0, 14), { step: 45, y: 16 });
}
$('#groups').addEventListener('click', e => { const rv = e.target.closest('[data-rv]'); if (rv) return api.reveal(rv.dataset.rv); const f = e.target.closest('.gf'); if (!f || !e.target.closest('.rad')) return; const gi = +f.closest('.grp').dataset.g, fi = +f.dataset.f; keep.set(gi, D.groups[gi].files[fi].path); paintDupes(false); });
$('#dScan').onclick = scanDupes; $('#dCancel').onclick = () => api.cancel('dupes');
$('#dTrash').onclick = async () => {
  const paths = []; D.groups.forEach((g, i) => g.files.forEach(f => { if (f.path !== keep.get(i)) paths.push(f.path); }));
  if (!paths.length) return;
  if (!(await sheet({ title: `Move ${F.count(paths.length, 'extra copy', 'extra copies')} to the Trash?`, body: 'The copy marked Kept stays in each group. You can press Undo, or put anything back from the Trash.', ok: 'Move to Trash' }))) return;
  const r = await trashPaths(paths, F.count(paths.length, 'extra copy', 'extra copies'));
  if (r && r.moved) { D.groups = D.groups.filter((g, i) => g.files.some(f => f.path !== keep.get(i) && !paths.includes(f.path)) ? true : false); paintDupes(false); if (!D.groups.length) { $('#groups').innerHTML = ''; $('#dEmpty').hidden = false; $('#dEmpty h3').textContent = 'One of each'; $('#dEmpty p').textContent = 'Every extra copy is in the Trash.'; } }
};
api?.on('dupes:progress', p => { $('#dNow').textContent = p.phase === 'hash' ? 'Comparing contents' : 'Looking in ' + String(p.dir || '').replace(INFO.home || '', '~'); $('#dSize').textContent = p.phase === 'hash' ? `${p.hashed} of ${p.todo} files compared` : F.count(p.files, 'file'); const b = $('#dBar'); if (p.phase === 'hash' && p.todo) { b.parentElement.classList.remove('busy'); b.style.transform = `scaleX(${(p.hashed / p.todo).toFixed(3)})`; } });

/* ------------------------------------------------------------------ Tidy Mac */
let TD = null;
async function loadTidy() { TD = await api.tidyState(); paintTidy(); }
function paintTidy() {
  const cards = TD.items.map(t => `<div class="tcard" data-t="${t.id}"><div class="th"><div><b>${E(t.title)}</b><p>${E(t.desc)}</p></div><button class="tg ${t.on ? 'on' : ''}" data-tg="${t.id}" title="${t.on ? 'Switch back' : 'Apply'}"><i></i></button></div><div class="tf">${t.on ? '<span class="on">On. yCleaner remembers what was there before.</span>' : `<span>${t.restart ? 'Restarts the ' + E(t.restart === 'SystemUIServer' ? 'menu bar' : t.restart) + ' for a moment' : 'No restart'}</span>`}</div></div>`);
  const desk = `<div class="tcard wide" data-t="desktop"><div class="th"><div><b>Tidy the Desktop</b><p>${TD.desktop.plan ? `${F.count(TD.desktop.plan, 'loose file')} on the Desktop. yCleaner moves them into Desktop, Tidied, one folder per month, and Undo puts them back.` : 'No loose files on the Desktop. Lovely.'}</p></div></div><div class="btns">${TD.desktop.undo ? '<button class="btn flow" id="deskUndo">Undo</button>' : ''}<button class="btn pri flow" id="deskGo" ${TD.desktop.plan ? '' : 'disabled'}>Tidy now</button></div></div>`;
  const guides = TD.guides.map(g => `<div class="tcard wide" data-t="${g.id}"><div class="th"><div><b>${E(g.title)}</b><p>${E(g.desc)}</p></div></div><button class="btn flow" data-guide="${g.id}">Open Notifications</button></div>`);
  $('#tgrid').innerHTML = desk + cards.join('') + guides.join('');
  if (!paintTidy.done) { paintTidy.done = true; rise($$('#tgrid .tcard'), { step: 40, y: 16 }); }
}
$('#tgrid').addEventListener('click', async e => {
  const tg = e.target.closest('[data-tg]'), gd = e.target.closest('[data-guide]');
  if (gd) return api.tidyGuide(gd.dataset.guide);
  if (e.target.id === 'deskGo') { if (!(await sheet({ title: 'Tidy the Desktop?', body: `${F.count(TD.desktop.plan, 'loose file')} move into Desktop, Tidied, in a folder for the month each was last changed. Folders stay where they are. Undo puts every file back.`, ok: 'Tidy now' }))) return; const n = await api.desktopTidy(); Y.sound('success'); toast(`${F.count(n, 'file')} tidied away.`, async () => { const k = await api.desktopUndo(); toast(`Put ${F.count(k, 'file')} back on the Desktop.`); loadTidy(); }); return loadTidy(); }
  if (e.target.id === 'deskUndo') { const k = await api.desktopUndo(); toast(`Put ${F.count(k, 'file')} back on the Desktop.`); return loadTidy(); }
  if (!tg) return;
  const t = TD.items.find(x => x.id === tg.dataset.tg); if (!t) return;
  if (!t.on && !(await sheet({ title: t.title, body: 'Here is exactly what yCleaner runs. It reads and keeps the current values first, so switching this off puts them back.', pre: t.what.join('\n'), ok: 'Apply' }))) return;
  tg.classList.toggle('on', !t.on); Y.sound(t.on ? 'off' : 'on');
  const r = await api.tidySet(t.id, !t.on); if (!r.ok) toast('That did not apply: ' + r.why); TD.items = r.items || TD.items; paintTidy();
});
$('#tRestore').onclick = async () => { const on = (TD || { items: [] }).items.filter(t => t.on); if (!on.length) return toast('Nothing to restore: every setting is as you had it.'); if (!(await sheet({ title: 'Restore all?', body: `${F.count(on.length, 'change')} switch back to exactly what was there before yCleaner.`, ok: 'Restore all' }))) return; const r = await api.tidyRestoreAll(); TD.items = r.items; paintTidy(); toast(`Restored ${F.count(r.n, 'change')}.`); };

/* ------------------------------------------------------------------ Login Items */
async function loadLogin() { paintAgents(await api.loginList()); }
function paintAgents(list) {
  $('#agents').innerHTML = list.length ? list.map(a => `<div class="row" data-a="${E(a.file)}"><div class="rl"><b>${E(a.name)}${a.system ? '<span class="chip">For every user</span>' : a.backedUp ? '<span class="chip">Off, in the backup</span>' : a.runAtLoad ? '<span class="chip acc">Runs at login</span>' : ''}</b><small>${E(a.label)}</small>${a.program ? `<code>${E(a.program)}</code>` : ''}</div>${a.system ? '<button class="btn flow" data-sys="1">In System Settings</button>' : `<button class="tg ${a.on ? 'on' : ''}" data-file="${E(a.file)}" data-on="${a.on ? 1 : 0}"><i></i></button>`}</div>`).join('') : '<div class="row"><div class="rl">No launch agents. A quiet Mac.</div></div>';
}
$('#agents').addEventListener('click', async e => {
  if (e.target.closest('[data-sys]')) return api.loginSettings();
  const tg = e.target.closest('.tg[data-file]'); if (!tg) return;
  const on = tg.dataset.on === '1'; tg.classList.toggle('on', !on); Y.sound(on ? 'off' : 'on');
  const r = await api.loginSet(tg.dataset.file, !on); if (!r.ok) toast('That did not switch: ' + r.why); else toast(on ? 'Switched off. Its file is safe in the backup folder.' : 'Switched on again.'); paintAgents(r.list);
});
$('#liShow').onclick = async () => { const r = await api.loginApps(); $('#liApps').innerHTML = r.ok ? (r.apps.length ? r.apps.map(a => `<span class="chip">${E(a)}</span>`).join(' ') : 'No apps open at login.') : 'macOS did not allow yCleaner to read the list. You can see it in Login Items settings.'; };
$('#liSettings').onclick = () => api.loginSettings();

/* ------------------------------------------------------------------ Settings */
function paintSettings() {
  $$('.seg[data-k]').forEach(s => s.querySelectorAll('button').forEach(b => b.classList.toggle('sel', S[s.dataset.k] === b.dataset.v)));
  $$('.tg[data-k]').forEach(t => { const k = t.dataset.k; const v = k.includes('.') ? (S[k.split('.')[0]] || {})[k.split('.')[1]] : S[k]; t.classList.toggle('on', !!v); });
  $('#aboutV').textContent = 'yCleaner ' + (INFO.version || '');
}
$('#p-settings').addEventListener('click', async e => {
  const sb = e.target.closest('.seg[data-k] button'), tg = e.target.closest('.tg[data-k]');
  if (sb) { S = await api.setSettings({ [sb.closest('.seg').dataset.k]: sb.dataset.v }); paintSettings(); }
  if (tg) { const k = tg.dataset.k; const cur = tg.classList.contains('on'); Y.sound(cur ? 'off' : 'on'); S = await api.setSettings(k.includes('.') ? { [k.split('.')[0]]: { [k.split('.')[1]]: !cur } } : { [k]: !cur }); paintSettings(); applyS(); }
});
$('#upCheck').onclick = () => api.updater('check');
$('#wnPlay').onclick = () => api.playWhatsNew(); $('#introPlay').onclick = () => api.playIntro();
// 1.1: live UI updates. Which interface runs, and the way back to the one that came with the app.
let LIVE = { n: 0, live: false, builtIn: false };
function paintLive() {
  $('#liveL').textContent = LIVE.live ? `Interface ${LIVE.n} (live)` : LIVE.builtIn && LIVE.available ? 'Built-in interface (chosen)' : 'Built-in interface';
  $('#liveB').innerHTML = LIVE.live ? '<button class="btn flow" id="liveBuiltIn">Use the built-in interface</button>' : LIVE.builtIn ? '<button class="btn flow" id="liveOn">Use live interface updates</button>' : '';
}
$('#liveB').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const r = await api.liveUIBuiltIn?.(b.id === 'liveBuiltIn'); if (r && !r.changed) { LIVE = r; paintLive(); if (b.id === 'liveOn') toast('Live interface updates are on'); }
});
function paintUpdater(u) { if (!u) return; const st = u.status; $('#upState').textContent = { checking: 'Looking for updates', available: `yCleaner ${String(u.latest).replace(/^v/, '')} is here`, downloading: 'Downloading the update', ready: 'Ready to restart into the update', error: 'Update paused', uptodate: 'yCleaner is up to date', updated: 'You are on the new version' }[st] || 'yCleaner is up to date'; $('#upSub').textContent = u.lastCheck ? 'Last checked ' + F.ago(u.lastCheck).replace('today', 'today') : 'Checks every 30 minutes, quietly'; }
api?.on('updater:state', paintUpdater);
function applyS() { motionOn = S.motion !== false; SP.setMotion(motionOn && !matchMedia('(prefers-reduced-motion: reduce)').matches); Y.setSounds(S.sounds !== false); }
api?.on('settings:update', s => { S = s; applyS(); if (current === 'settings') paintSettings(); });
function paintFoot() { $('#foot').innerHTML = INFO.freedTotal ? `<b>${F.size(INFO.freedTotal)}</b>freed with yCleaner${INFO.lastClean ? ', last ' + F.ago(INFO.lastClean) : ''}` : `<b>${F.size((INFO.disk || {}).free)}</b>free on this Mac`; $('#ver').textContent = 'Version ' + (INFO.version || ''); }

/* ------------------------------------------------------------------ start */
(async () => {
  [S, INFO] = await Promise.all([api.getSettings(), api.info()]); applyS(); paintFoot();
  const qs = new URLSearchParams(location.search), q = qs.get('s'); go(q || 'home', true); paintRing();
  if (QUIET && +qs.get('y') > 0) requestAnimationFrame(() => { $('#main').scrollTop = +qs.get('y'); });
  rise([...$$('#p-' + (q || 'home') + ' .hero > *')], { step: 90, y: 18, ms: 800 });
  fdaBanner(INFO.fda); paintUpdater(await api.updater('state'));
  LIVE = { ...LIVE, ...(await api.liveUI?.().catch(() => null) || {}) }; paintLive();
})();
window.__ycl = { get route() { return current; }, get scrollY() { return $('#main').scrollTop; },
  // 1.1.2: may main reload this window onto a newer interface now? Not while it cleans, a sheet asks something, an Undo
  // toast is up, text is being typed, or the screen in front shows results that a reload would drop (a scan's list)
  get busy() { const a = document.activeElement; return !!(cleaning || $('#sheet').classList.contains('on') || ($('#toast').classList.contains('on') && toastFn) ||
    (a && a !== document.body && (a.isContentEditable || /^(INPUT|TEXTAREA)$/.test(a.tagName)) && /^(text|search|)$/.test(a.type || '') && String(a.value || '').length) ||
    (current === 'smart' && J) || (current === 'lens' && L) || (current === 'dupes' && D)); },
  go, scanJunk, scanLens, scanDupes, loadTidy, loadLogin, get J() { return J; }, get L() { return L; }, get D() { return D; }, setView: v => { lensView = v; $$('#lView button').forEach(x => x.classList.toggle('sel', x.dataset.v === v)); if (L) paintMap(); }, sheet, closeSheet, toast, clean: () => $('#jClean').click(), ring: ringSp };
})();
