// yCleaner's What's new: the film (ui/whatsnew.html) plays ONCE after yCleaner updates to a new version, and again from
// Settings, About. Standing rule (CLAUDE.md): every update rewrites WHATS_NEW with ONLY that version's changes and makes
// the film, the intro and the update card better than the last version. The update card's "What is new" list reads it too.
const WHATS_NEW = {
  version: '1.1.2',
  items: [
    { icon: 'spark', text: 'New screens land within minutes: yCleaner looks for a new interface 5 seconds after it opens, every 10 minutes, and when you come back to it, instead of every few hours' },
    { icon: 'check', text: 'The open window takes a new interface by itself once you have left it be for a minute and nothing is scanning, cleaning or asking, on the same screen you were on' },
    { icon: 'shield', text: 'Each look is nearly free: yCleaner only asks whether anything changed, and downloads only when there is something new' },
    { icon: 'film', text: 'The update card says how long ago a new interface came in, and the intro shows one landing within minutes' },
  ],
};
function wantsWhatsNew(version, seen) {
  const v = String(version || ''), f = String(WHATS_NEW.version || ''), norm = x => x.replace(/(\.0)+$/, '');
  if (!v || !f || seen === v) return false;
  return norm(v) === norm(f) || v.startsWith(f + '.');
}
const data = (version) => ({ version, forVersion: WHATS_NEW.version, items: WHATS_NEW.items.map(i => ({ ...i })) });
module.exports = { WHATS_NEW, wantsWhatsNew, data };
