/* yCleaner's update card (from YourperDock 1.2.1's, made over): it unfolds from a hinge line when it arrives and folds
   shut as yCleaner restarts. The version in the rail flips to the new one on a spring, the restart has its own
   three-beat track (Save, Swap, Back) that fills as each beat happens, and the "What is new" lines rise in one after
   another. Real download numbers, Reconnecting when GitHub stalls, a plain error with Try again (it resumes) and
   Download in browser, never an endless spinner, and a restart that says what it does.
   1.1.2 adds: up to date on a live interface, the card says how long ago it came in and how often yCleaner looks, with
   a small emerald dot that beats once beside the line.
   1.1.1 adds: the signature seal at the foot of the rail ("Signed", "Nauman Munir, notarized by Apple"), read from the
   copy's own signature, and the welcome after an update says once that permissions now stay granted.
   1.1 adds: up to date, the card also says when a newer interface came in on its own since this release (live UI
   updates), on its own beat.
   1.0 adds: the ring around the icon fills on the download, and on Ready the icon gives one small sweep of its own. */
(() => {
const $ = s => document.querySelector(s), api = window.ycl, Y = window.YCL, M = window.Spring;
{ const r = M.simulate(M.SPRINGS.pop, 0, 1, 120, 2000), end = (r.settleMs || 900) / 1000, pts = []; for (let i = 0; i <= 32; i++) { const t = end * i / 32, p = r.path.find(q => q[0] >= t) || r.path[r.path.length - 1]; pts.push(i === 32 ? 1 : p[1]); } document.documentElement.style.setProperty('--sp', `linear(${pts.map(x => +x.toFixed(4)).join(', ')})`); }
const fmt = b => (b / 1048576).toFixed(1) + ' MB', secs = s => s >= 60 ? Math.round(s / 60) + ' min' : Math.max(1, s) + ' s';
$('#x').innerHTML = Y.ic('x'); $('#ei').innerHTML = Y.ic('alert'); $('#chk').innerHTML = Y.ic('check'); $('#verified').innerHTML = Y.ic('shield') + 'Verified';
document.querySelectorAll('.st i').forEach(d => d.innerHTML = Y.ic('check'));
// the card unfolds from a hinge line as it arrives and folds shut on the last beat of a restart
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
$('#card').animate(RM ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(-10px) scaleY(.08)' }, { opacity: 1, offset: .3 }, { opacity: 1, transform: 'none' }], { duration: RM ? 300 : 760, easing: getComputedStyle(document.documentElement).getPropertyValue('--sp').trim() || 'ease-out' });
let folded = null;
function foldShut() { if (RM || folded) return; folded = $('#card').animate([{ transform: 'none', opacity: 1 }, { transform: 'scaleY(.04)', opacity: 1, offset: .8 }, { transform: 'scaleY(.04)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.6,0,.25,1)', fill: 'forwards' }); }
function unfold() { if (folded) { folded.cancel(); folded = null; } }
let U = {}, restartT = [], goT = 0, swept = '', LIVE = { live: false, n: 0 };
function paint(u) {
  if (u && u.status !== U.status) { clearTimeout(goT); $('#go').classList.remove('going'); }
  U = u || {}; const st = U.status || 'idle', L = String(U.latest || '').replace(/^v/, ''), C = U.current || '', c = $('#card');
  const recon = st === 'downloading' && !!U.reconnecting, dlErr = st === 'error' && U.errorKind === 'download';
  c.className = 'card ' + st + (recon ? ' recon' : '');
  const V = (st === 'updated' || st === 'uptodate' || !L) ? C : L, VV = V.split('.').slice(0, 2).join('.'), bv = $('#bigv');
  if (bv.textContent !== VV) { const had = bv.dataset.v; bv.textContent = VV; bv.dataset.v = VV; if (had && !matchMedia('(prefers-reduced-motion: reduce)').matches) bv.animate([{ opacity: 0, transform: 'translateY(16px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: getComputedStyle(document.documentElement).getPropertyValue('--sp').trim() || 'ease-out' }); }
  const E = Y.esc;
  const T = { available: ['New version', `yCleaner <em>${E(L)}</em> is here`, 'It downloads in the background. You choose when to restart.'], checking: ['Software update', 'Looking for updates', 'One moment.'],
    downloading: ['Downloading', `Getting yCleaner <em>${E(L)}</em>`, 'Keep working, nothing you are doing is touched.'], unpacking: ['Almost there', `Checking <em>${E(L)}</em>`, 'Making sure the download is complete and exactly the release.'],
    ready: ['Ready to install', `yCleaner <em>${E(L)}</em> is ready`, 'Restart now. It takes about 3 seconds, and your settings and anything in the Trash stay exactly as they are.'],
    installing: ['Restarting', 'See you in a moment', 'Closing yCleaner.'],
    error: dlErr ? ['Update paused', `<em>${E(L)}</em> did not finish`, ''] : U.errorKind === 'check' ? ['Update paused', 'Could not check', ''] : ['Update paused', 'Not this time', ''],
    uptodate: ['All good', 'yCleaner is up to date', ''], updated: ['You are on the new version', `Welcome to yCleaner <em>${E(C)}</em>`, 'Here is what changed.'] }[st] || ['Software update', 'Update yCleaner', ''];
  $('#eye').textContent = T[0]; $('#title').innerHTML = T[1]; $('#sub').textContent = T[2]; $('#sub').style.display = T[2] ? '' : 'none';
  // 1.1.2: and when, and how soon the next one would land (yCleaner looks every 10 minutes and swaps the window while you leave it be)
  if (st === 'uptodate' && LIVE.live) { const m = LIVE.at ? Math.round((Date.now() - LIVE.at) / 60000) : -1, when = m < 0 ? 'since this release' : m < 1 ? 'just now' : m === 1 ? 'a minute ago' : m < 60 ? `${m} minutes ago` : m < 1440 ? `${Math.round(m / 60)} hours ago` : 'since this release';
    $('#card').classList.add('livein');
    $('#sub').textContent = `Interface ${LIVE.n} came in on its own ${when}. yCleaner looks for new screens every ${Math.round((LIVE.every || 600000) / 60000)} minutes and swaps them in while you leave it be, with no restart.`; $('#sub').style.display = ''; if (!paint.liveSaid && !RM) { paint.liveSaid = true; $('#sub').animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 160, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }); } }
  if (recon) { $('#eye').textContent = 'Reconnecting'; $('#sub').textContent = 'GitHub stopped sending for a moment. yCleaner picks up where it left off.'; $('#sub').style.display = ''; }
  const flow = (['available', 'downloading', 'unpacking', 'ready', 'installing'].includes(st) || dlErr) && L && L !== C;
  $('#tube').style.display = flow ? '' : 'none'; $('#steps').style.display = flow && st !== 'available' ? '' : 'none'; $('#from').textContent = C; $('#to').textContent = L;
  const p = st === 'downloading' || dlErr ? (U.size ? Math.min(99, Math.floor((U.bytes || 0) / U.size * 100)) : (U.progress || 0)) : ['unpacking', 'ready', 'installing'].includes(st) ? 100 : 0;
  $('#fill').style.setProperty('--f', p / 100); $('#ring').style.setProperty('--p', p);
  const at = { downloading: 0, unpacking: 1, ready: 2, installing: 2 }[st];
  document.querySelectorAll('.st').forEach(s => { const i = +s.dataset.s; s.classList.toggle('done', at != null && (i < at || (st === 'installing' && i < 2))); s.classList.toggle('now', at != null && i === at && st !== 'ready'); s.classList.toggle('halt', dlErr && i === 0); });
  $('#s3').textContent = st === 'installing' ? 'Restarting' : 'Restart';
  restartT.forEach(clearTimeout); restartT = [];
  const beat = (k) => { $('#rsf').style.setProperty('--r', k / 3); document.querySelectorAll('.rsl').forEach(x => x.classList.toggle('on', +x.dataset.k <= k)); };
  $('#rs').classList.toggle('show', st === 'installing'); if (st !== 'installing') beat(0);
  if (st === 'installing') { const say = (t, ms, k) => restartT.push(setTimeout(() => { if (U.status === 'installing') { $('#sub').textContent = t; beat(k); $('#sub').animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 400 }); } }, ms)); say('Saving where you are.', 700, 1); say(`Swapping in ${L}.`, 1500, 2); say('Opening yCleaner again, right where you were.', 2400, 3); restartT.push(setTimeout(() => { if (U.status === 'installing') foldShut(); }, 2900)); } else unfold();
  $('#dl').classList.toggle('show', st === 'downloading'); $('#pc').textContent = p;
  $('#m1').innerHTML = U.size ? `<b>${fmt(U.bytes || 0)}</b> of ${fmt(U.size)}` : `<b>${fmt(U.bytes || 0)}</b>`;
  $('#m2').innerHTML = recon ? 'waiting for GitHub' : U.speed > 1024 ? `<b>${fmt(U.speed)}/s</b>${U.eta ? ', about ' + secs(U.eta) + ' left' : ''}` : 'starting';
  const A = U.attempt || 1, Tt = U.tries || 0; $('#try').textContent = A > 1 ? (Tt && A <= Tt ? `Attempt ${A} of ${Tt}` : `Attempt ${A}`) : '';
  $('#dls').textContent = recon ? `Reconnecting at ${p}%` : A > 1 ? 'Connected again, resuming' : 'Downloading from GitHub';
  $('#err').classList.toggle('show', st === 'error'); if (st === 'error') { $('#eh').textContent = dlErr ? 'The download stopped' : U.errorKind === 'check' ? 'GitHub did not answer' : 'Something went wrong'; $('#ep').textContent = (U.error || 'yCleaner will try again on its own.') + (U.browserUrl ? ' Or download it in your browser and install it by hand.' : ''); }
  $('#web').style.display = st === 'error' && U.browserUrl ? '' : 'none';
  const news = (st === 'available' || st === 'ready' || st === 'updated') && U.whatsNew?.length; $('#notes').classList.toggle('show', !!news);
  if (news) { $('#nh').innerHTML = `What is new in ${E(st === 'updated' ? C : L)} <span>${U.whatsNew.length} change${U.whatsNew.length === 1 ? '' : 's'}</span>`; $('#news').innerHTML = U.whatsNew.map((t, i) => `<li style="--i:${i}"><b>${i + 1}</b><span>${E(t)}</span></li>`).join(''); }
  if (st === 'ready' && swept !== L && !RM) { swept = L; const im = document.querySelector('.mark img'); im && im.animate([{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(-8deg) scale(1.06)', offset: .35 }, { transform: 'none' }], { duration: 900, easing: getComputedStyle(document.documentElement).getPropertyValue('--sp').trim() || 'ease-out' }); }
  const sg = U.signed && U.signed.name ? U.signed : null; $('#seal').classList.toggle('show', !!sg && ['ready', 'installing', 'updated', 'uptodate', 'available'].includes(st));
  if (sg) { $('#sealr').innerHTML = Y.ic('check'); $('#sealb').textContent = 'Signed'; $('#seals').textContent = sg.notarized ? `${sg.name}, notarized by Apple` : sg.name; $('#seal').title = `Signed with Developer ID (team ${sg.team})${sg.notarized ? ' and notarized by Apple' : ''}`; }
  if (st === 'updated' && sg && sg.notarized) { $('#sub').textContent = 'Signed and notarized now, so macOS keeps your permissions from here on. If it asks for Full Disk Access once more, allow it and it sticks.'; $('#sub').style.display = ''; }
  $('#verified').style.visibility = ['ready', 'installing', 'updated', 'unpacking'].includes(st) ? 'visible' : 'hidden';
  const b = $('#go'); b.disabled = false;
  if (st === 'ready') b.textContent = 'Restart now'; else if (st === 'downloading') b.textContent = 'Cancel'; else if (st === 'error') b.textContent = 'Try again';
  else if (st === 'checking' || st === 'installing' || st === 'unpacking') { b.innerHTML = `<i class="sp"></i>${st === 'installing' ? 'Restarting' : st === 'unpacking' ? 'Verifying' : 'Checking'}`; b.disabled = true; }
  else if (st === 'updated' || st === 'uptodate') b.textContent = 'Done'; else b.textContent = 'Update now';
  b.classList.toggle('pri', !(st === 'downloading' || st === 'unpacking')); b.style.display = st === 'installing' ? 'none' : '';
  $('#skip').style.display = (st === 'available' || st === 'ready') ? '' : 'none'; $('#later').style.display = ['updated', 'uptodate', 'installing', 'checking', 'error'].includes(st) ? 'none' : '';
  requestAnimationFrame(() => api?.updHeight(Math.ceil($('#card').offsetHeight + 40)));
}
function pressed() { const b = $('#go'); b.classList.add('going'); b.innerHTML = '<i class="sp"></i>Starting'; clearTimeout(goT); goT = setTimeout(() => { b.classList.remove('going'); paint(U); }, 10000); }
$('#go').onclick = () => { const st = U.status; if (['unpacking', 'checking', 'installing'].includes(st)) return;
  if (st === 'ready') { pressed(); api?.updater('install'); } else if (st === 'downloading') api?.updater('cancel'); else if (st === 'error') { pressed(); api?.updater('retry'); }
  else if (st === 'updated' || st === 'uptodate') api?.updater('close'); else { pressed(); api?.updater('download'); } };
$('#later').onclick = () => api?.updater('later'); $('#web').onclick = () => api?.updater('browser'); $('#skip').onclick = () => api?.updater('skip');
$('#x').onclick = () => api?.updater(U.status === 'updated' || U.status === 'uptodate' ? 'close' : 'later');
addEventListener('keydown', e => { if (e.key === 'Escape') $('#x').click(); else if (e.key === 'Enter' && !$('#go').disabled && U.status !== 'downloading') $('#go').click(); });
(async () => { LIVE = await api?.liveUI?.().catch(() => null) || LIVE; paint(await api?.updater('state') || {}); api?.on('updater:state', paint); })();
window.__upd = { paint };
})();
