// The scan worker: Smart Clean, Space Lens and Duplicates walk the disk here, never on the main thread (which only posts a
// message and hears back). In: { id, type: 'junk'|'lens'|'dupes', args } or { cancel: id }. Out: { id, progress } many
// times (at most every 80 ms, plus at each category or folder end), then { id, done } or { id, error }.
const { parentPort } = require('worker_threads');
const Scan = require('./scan.js');
const jobs = new Map();
parentPort.on('message', async (m) => {
  if (m && m.cancel) { const j = jobs.get(m.cancel); if (j) j.cancelled = true; return; }
  const { id, type, args } = m || {}; const job = { cancelled: false, last: 0 };
  job.tick = (p, force) => { const n = Date.now(); if (!force && n - job.last < 80) return; job.last = n; parentPort.postMessage({ id, progress: p }); };
  jobs.set(id, job);
  try {
    let r;
    if (type === 'junk') r = await Scan.scanJunk(args.home, args.ctx, job);
    else if (type === 'lens') r = await Scan.lens(args.root, job, args.opts);
    else if (type === 'dupes') r = await Scan.dupes(args.roots, job, args.opts);
    else if (type === 'du') r = await Scan.du(args.path, job);
    else throw new Error('unknown job ' + type);
    parentPort.postMessage({ id, done: r });
  } catch (e) { parentPort.postMessage({ id, error: String(e && e.message || e) }); }
  jobs.delete(id);
});
