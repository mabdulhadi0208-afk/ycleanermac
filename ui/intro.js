/* yCleaner's intro: a short film, then a three-step tour.
   1. The letterbox opens on ink, a hairline draws, and "yCleaner" rises letter by letter.
   2. The title lifts away onto a cluttered desktop: files drop in on springs, every which way.
   3. One emerald line sweeps across. Each file it passes tips and falls away into nothing, and the desktop is calm.
   4. The space it gave back counts up at monument size.
   4b. (1.1) Live interface updates: the emerald line crosses once more and a new face for yCleaner turns over in place,
      "New screens arrive on their own", the way the interface now updates between releases.
   4c. (1.1.1) Signed: an emerald seal stamps down in the middle of the frame, a check pops inside it and a hairline ring
      ripples out once, under "Signed by its developer, notarized by Apple". macOS opens it without a warning, and
      permissions stay granted across updates.
   4d. (1.1.2) Within minutes: a small clock face's hand sweeps once, and as it comes round a miniature yCleaner window
      beside it turns over to its fresh face on the same screen, under "New screens land within minutes". Open windows now
      take a new interface by themselves once you leave them be.
   5. Three cards: Smart Clean, Space Lens, Tidy Mac, under the promise that everything goes to the Trash first.
   6. The tour: where to start, what is safe, and how everything comes back. Skip or Escape end it at any point.
   Transform and opacity only, springs from ui/spring.js; every animation ends, nothing loops. */
(() => {
'use strict';
const api = window.ycl, SP = window.Spring, Y = window.YCL, $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sp = SP.easing(SP.SPRINGS.pop, 40).css, calm = SP.easing(SP.SPRINGS.jelly, 40).css;
const timers = []; const at = (ms, fn) => timers.push(setTimeout(fn, reduce ? Math.min(ms, 50) : ms));
const anim = (el, kf, o) => el.animate(kf, { fill: 'forwards', easing: sp, duration: 700, ...o });
const bars = [$('#bt'), $('#bb')];
let ended = false;
function end() { if (ended) return; ended = true; timers.forEach(clearTimeout); const D = reduce ? 0 : 1;
  bars.forEach(b => b.animate([{ transform: getComputedStyle(b).transform === 'none' ? 'scaleY(.13)' : getComputedStyle(b).transform }, { transform: 'scaleY(1)' }], { duration: 460 * D, easing: 'cubic-bezier(.6,0,.25,1)', fill: 'forwards' }));
  $('#fold').animate([{ opacity: 0, transform: 'scaleX(0)' }, { opacity: 1, transform: 'scaleX(1)' }], { duration: 420 * D, delay: 260 * D, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
  const a = $('#film').animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.985)' }], { duration: 320, delay: 640 * D, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }); a.onfinish = () => api?.introDone(); setTimeout(() => api?.introDone(), 1400); }
$('#skip').onclick = end; addEventListener('keydown', e => { if (e.key === 'Escape') end(); else if (e.key === 'Enter' && !$('#next').classList.contains('hidden')) $('#next').click(); });

/* the title, letter by letter: the y in emerald italic */
$('#title').innerHTML = [...'yCleaner'].map((c, i) => i === 0 ? `<span><em>${c}</em></span>` : `<span>${c}</span>`).join('');
/* the clutter: a scatter of files, placed by a fixed pseudo-random sequence so the film is the same every time */
const NAMES = ['Screenshot 2026-03-02.png', 'Installer.dmg', 'cache.db', 'Untitled 7.txt', 'Archive.zip', 'IMG_4410 copy.heic', 'old-build.log', 'Setup.pkg', 'Notes (2).rtf', 'Screen Recording.mov', 'report final final.pdf', 'DerivedData', 'tmp-1182', 'Invoice copy.pdf'];
const TINT = ['#1f6b52', '#857e71', '#a8323f', '#5d574c', '#2b2925'];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const desk = $('#desk'); const files = NAMES.map((n, i) => { const f = document.createElement('div'); f.className = 'fi'; const x = 4 + rnd() * 86, y = 6 + rnd() * 62, r = (rnd() - .5) * 26; f.style.left = x + '%'; f.style.top = y + '%'; f.style.setProperty('--c', TINT[i % TINT.length]); f.dataset.r = r.toFixed(1); f.innerHTML = `<i></i><b>${Y.esc(n)}</b>`; desk.appendChild(f); return f; });
/* the cards */
const CARDS = [['sweep', 'Smart Clean', 'Caches, logs, Xcode leftovers and old installers. Tick what goes; you see every size first.'],
  ['lens', 'Space Lens', 'The biggest folders and files in your home, as a calm list or a map. Open, reveal, or let go.'],
  ['tidy', 'Tidy Mac', 'Hide desktop icons, calm the Dock and Finder. Every change shows what it does, and switches back.']];
$('#cards').innerHTML = CARDS.map(([i, h, p]) => `<div class="card">${Y.ic(i)}<h4>${h}</h4><p>${p}</p></div>`).join('');
$('#safet').innerHTML = Y.ic('shield') + 'Everything goes to the Trash first, so it all comes back';
/* the tour */
const STEPS = [['Start', 'Press Scan my Mac', 'On the Clean home. yCleaner looks through caches, logs and leftovers and shows you each one with its size. Nothing moves yet.'],
  ['Choose', 'Tick what goes', 'Smart Clean ticks the safe things for you; open any category to see every item, and untick what you want to keep. iOS backups are never ticked for you.'],
  ['Undo', 'Everything comes back', 'Cleaned items wait in the Trash, with Undo right there. Tidy Mac remembers every setting it changes, and Restore all puts them back.']];
let step = -1;
function showStep(i) {
  step = i; const t = $('#tut'); t.classList.remove('hidden');
  $('#tn').textContent = `${i + 1} of ${STEPS.length}`; $('#th').textContent = STEPS[i][1]; $('#tp').textContent = STEPS[i][2];
  anim(t, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 640 });
  document.querySelectorAll('#dots i').forEach((d, k) => d.classList.toggle('on', k === i));
  $('#next').textContent = i === STEPS.length - 1 ? 'Start using yCleaner' : 'Next';
}
$('#next').onclick = () => { Y.sound('click'); if (step >= STEPS.length - 1) end(); else showStep(step + 1); };

(async () => {
  await api?.introData?.();
  bars.forEach(b => anim(b, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(.13)' }], { duration: 1100, easing: 'cubic-bezier(.7,0,.2,1)' }));
  at(500, () => anim($('#hair'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 1100, easing: 'cubic-bezier(.6,0,.2,1)' }));
  at(700, () => anim($('#eyebrow'), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 800 }));
  at(900, () => document.querySelectorAll('#title span').forEach((s, i) => anim(s, [{ opacity: 0, transform: 'translateY(40px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: i * 60 })));
  at(1900, () => anim($('#sub'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 800 }));
  // the title lifts away; the clutter drops in
  at(3400, () => { for (const el of [$('#title'), $('#sub'), $('#eyebrow')]) anim(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-30px) scale(.97)' }], { duration: 700, easing: 'cubic-bezier(.4,0,.2,1)' });
    anim($('#hair'), [{ transform: 'scaleX(1)', opacity: 1 }, { transform: 'scaleX(.6)', opacity: 0 }], { duration: 700 }); anim($('#desk'), [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 200 }); });
  at(3800, () => files.forEach((f, i) => { f.animate([{ opacity: 0, transform: `translateY(-70px) rotate(${f.dataset.r * 2}deg) scale(.7)` }, { opacity: 1, transform: `rotate(${f.dataset.r}deg)` }], { duration: 760, delay: i * 70, easing: sp, fill: 'forwards' }); if (i % 3 === 0) setTimeout(() => Y.sound('hover'), i * 70); }));
  // the sweep: one emerald line crosses, and every file it passes tips and falls away
  at(5600, () => { const film = $('#film').getBoundingClientRect(), W = film.width, s = $('#sweep');
    s.animate([{ opacity: 0, transform: 'translateX(60px)' }, { opacity: 1, offset: .08 }, { opacity: 1, offset: .92 }, { opacity: 0, transform: `translateX(${W - 60}px)` }], { duration: 1500, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });
    files.forEach(f => { const r = f.getBoundingClientRect(), x = (r.left - film.left + r.width / 2) / W; const t = 1500 * Math.max(0, Math.min(1, (x * W - 60) / (W - 120)));
      f.animate([{ opacity: 1, transform: `rotate(${f.dataset.r}deg)` }, { opacity: 0, transform: `translate(${20 + x * 30}px, 46px) rotate(${+f.dataset.r + 38}deg) scale(.55)` }], { duration: 640, delay: t, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }); });
    setTimeout(() => Y.sound('success'), 1300); });
  // what came back, counting up
  at(7400, () => { anim($('#desk'), [{ opacity: 1 }, { opacity: 0 }], { duration: 500 }); anim($('#freed'), [{ opacity: 0, transform: 'translateY(30px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: calm });
    const s = new SP.Spring(0, 'ring', v => ($('#fn').textContent = v.toFixed(1))); s.onRest = () => ($('#fn').textContent = '12.4'); s.to(12.4); });
  at(9600, () => anim($('#freed'), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-24px) scale(.97)' }], { duration: 600, easing: 'cubic-bezier(.4,0,.2,1)' }));
  // 1.1: live interface updates. The emerald line crosses once more, and the words turn over to their new face in place
  at(10150, () => { const film = $('#film').getBoundingClientRect(), W = film.width, s = $('#sweep'), c = document.createElement('div'); c.className = 'live11';
    c.innerHTML = '<b>New screens arrive <em>on their own</em></b><small>Fixes to the interface reach you between releases. No restart.</small>'; $('#film').appendChild(c);
    s.animate([{ opacity: 0, transform: 'translateX(60px)' }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .9 }, { opacity: 0, transform: `translateX(${W - 60}px)` }], { duration: 1000, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });
    c.animate([{ opacity: 0, transform: 'perspective(600px) rotateX(-70deg) translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 820, delay: 380, easing: sp, fill: 'both' });
    setTimeout(() => Y.sound('hover'), 420);
    setTimeout(() => c.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-20px) scale(.97)' }], { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).onfinish = () => c.remove(), 1400); });
  // 1.1.1: the seal. It stamps down on a spring, the check pops in, one ring ripples out, and the words rise under it
  at(12100, () => { const c = document.createElement('div'); c.className = 'seal111';
    c.innerHTML = `<div class="sl"><i class="rip"></i><i class="ring"></i><span class="ck">${Y.ic('check')}</span></div><b>Signed by its developer, <em>notarized by Apple</em></b><small>macOS opens yCleaner without a warning, and the permissions you give it stay given across updates.</small>`;
    $('#film').appendChild(c); const sl = c.querySelector('.sl');
    c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'forwards' });
    sl.animate([{ opacity: 0, transform: 'translateY(-46px) scale(1.5) rotate(-14deg)' }, { opacity: 1, transform: 'none' }], { duration: 760, easing: sp, fill: 'both' });
    c.querySelector('.ck').animate([{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 420, easing: sp, fill: 'both' });
    c.querySelector('.rip').animate([{ opacity: .9, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(2.6)' }], { duration: 1100, delay: 480, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
    for (const [el, d] of [[c.querySelector('b'), 560], [c.querySelector('small'), 760]]) el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: d, easing: calm, fill: 'both' });
    setTimeout(() => Y.sound('success'), 470);
    setTimeout(() => c.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-20px) scale(.97)' }], { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).onfinish = () => c.remove(), 2450); });
  // 1.1.2: within minutes. The clock hand sweeps once; as it comes round, the little window turns over to its fresh face
  at(15100, () => { const c = document.createElement('div'); c.className = 'min112';
    c.innerHTML = '<div class="row"><div class="clk"><i class="hand"></i><i class="pip"></i></div><div class="win"><i class="bar"></i><i class="ln a"></i><i class="ln b"></i><i class="ln c"></i></div></div><b>New screens land <em>within minutes</em></b><small>An open window takes a new interface by itself once you leave it be, on the same screen.</small>';
    $('#film').appendChild(c); c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'forwards' });
    c.querySelector('.row').animate([{ opacity: 0, transform: 'translateY(16px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: sp, fill: 'both' });
    c.querySelector('.hand').animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 900, delay: 350, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'both' });
    c.querySelector('.win').animate([{ transform: 'perspective(500px) rotateY(0deg)' }, { transform: 'perspective(500px) rotateY(90deg)', offset: .5 }, { transform: 'perspective(500px) rotateY(0deg)' }], { duration: 640, delay: 1150, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
    setTimeout(() => c.querySelector('.win').classList.add('fresh'), 1470);
    for (const [el, d] of [[c.querySelector('b'), 500], [c.querySelector('small'), 700]]) el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: d, easing: calm, fill: 'both' });
    setTimeout(() => Y.sound('hover'), 1200);
    setTimeout(() => c.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-20px) scale(.97)' }], { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).onfinish = () => c.remove(), 2400); });
  // the cards and the promise
  at(17900, () => { document.querySelectorAll('.card').forEach((c, i) => anim(c, [{ opacity: 0, transform: 'translateY(26px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: i * 120 })); anim($('#safe'), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 300 }); });
  at(21500, () => { document.querySelectorAll('.card').forEach((c, i) => anim(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-16px)' }], { duration: 420, delay: i * 50, easing: 'cubic-bezier(.4,0,.2,1)' })); anim($('#safe'), [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }); });
  at(22100, () => { $('#cards').classList.add('hidden'); $('#next').classList.remove('hidden'); $('#dots').classList.remove('hidden'); $('#skip').textContent = 'Skip'; showStep(0); });
})();
window.__intro = { get step() { return step; }, showStep, end };
})();
