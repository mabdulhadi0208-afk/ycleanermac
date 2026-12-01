// yCleaner's What's new: the film (ui/whatsnew.html) plays ONCE after yCleaner updates to a new version, and again from
// Settings, About. Standing rule (CLAUDE.md): every update rewrites WHATS_NEW with ONLY that version's changes and makes
// the film, the intro and the update card better than the last version. The update card's "What is new" list reads it too.
const WHATS_NEW = {
  version: '1.1.0',
  items: [
    { icon: 'spark', text: 'Live interface updates: fixes and touches to yCleaner\'s screens can now arrive between releases, the way a website updates. No download to wait for and no restart' },
    { icon: 'reveal', text: 'A new interface is used the next time a window opens, and never swaps in under you while you scan or clean' },
    { icon: 'shield', text: 'Safe by design: every interface is checked against its fingerprint first, only screens ever change (never what cleans), and if one misbehaves the built-in interface comes back on its own' },
    { icon: 'gear', text: 'Settings, About shows which interface runs, and Use the built-in interface takes you back to the one that came with the app' },
  ],
};
function wantsWhatsNew(version, seen) {
  const v = String(version || ''), f = String(WHATS_NEW.version || ''), norm = x => x.replace(/(\.0)+$/, '');
  if (!v || !f || seen === v) return false;
  return norm(v) === norm(f) || v.startsWith(f + '.');
}
const data = (version) => ({ version, forVersion: WHATS_NEW.version, items: WHATS_NEW.items.map(i => ({ ...i })) });
module.exports = { WHATS_NEW, wantsWhatsNew, data };
