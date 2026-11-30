// yCleaner's settings: defaults and sanitize. Anything unknown or out of range falls back to the default.
const DEFAULTS = {
  theme: 'auto',            // auto | paper | ink
  sounds: true,             // interface sounds
  motion: true,             // springs and entrances (off = instant)
  menuBar: false,           // the optional menu-bar icon
  weeklyReminder: true,     // a local notification when the last clean is a week old
  lastClean: 0, lastReminder: 0, freedTotal: 0,
  introSeen: false, whatsNewSeen: '',
  updater: { auto: true, popup: true, pollSeconds: 1800, skipped: null },
  ticks: {},                // Smart Clean: which categories the user ticked last time (id -> bool)
};
const LOCAL = ['introSeen', 'whatsNewSeen', 'lastClean', 'lastReminder', 'freedTotal'];
const pick = (v, list, d) => (list.includes(v) ? v : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const num = (v, d) => (Number.isFinite(v) && v >= 0 ? v : d);
function sanitize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, D = DEFAULTS, u = r.updater && typeof r.updater === 'object' ? r.updater : {};
  const ticks = {}; if (r.ticks && typeof r.ticks === 'object') for (const [k, v] of Object.entries(r.ticks)) if (/^[a-z]+$/.test(k) && typeof v === 'boolean') ticks[k] = v;
  return {
    theme: pick(r.theme, ['auto', 'paper', 'ink'], D.theme), sounds: bool(r.sounds, D.sounds), motion: bool(r.motion, D.motion),
    menuBar: bool(r.menuBar, D.menuBar), weeklyReminder: bool(r.weeklyReminder, D.weeklyReminder),
    lastClean: num(r.lastClean, 0), lastReminder: num(r.lastReminder, 0), freedTotal: num(r.freedTotal, 0),
    introSeen: bool(r.introSeen, false), whatsNewSeen: typeof r.whatsNewSeen === 'string' ? r.whatsNewSeen.slice(0, 32) : '',
    updater: { auto: bool(u.auto, true), popup: bool(u.popup, true), pollSeconds: pick(u.pollSeconds, [1800, 3600, 21600], 1800), skipped: typeof u.skipped === 'string' ? u.skipped : null },
    ticks,
  };
}
module.exports = { DEFAULTS, LOCAL, sanitize };
