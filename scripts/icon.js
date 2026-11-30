// Renders yCleaner's icon: build/icon.svg, build/icon.png (1024), build/icon.icns (via scripts/icns.py), and the menu-bar
// template icons assets/trayTemplate.png and @2x. A calm squircle in ink: the storage ring as a hairline track, one
// emerald sweep around it, and a small paper sparkle at its heart.  Run: node scripts/icon.js   (needs Playwright's Chromium)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
// macOS icon grid: an 824 squircle centred on 1024. The sweep: a 300 deg arc of r 250 from 12 o'clock, clockwise.
const R = 250, C = 512, a0 = -90, a1 = a0 + 300, pt = (a) => [C + R * Math.cos(a * Math.PI / 180), C + R * Math.sin(a * Math.PI / 180)];
const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
const spark = (cx, cy, s) => `M${cx} ${cy - s}C${cx + s * .12} ${cy - s * .12} ${cx + s * .12} ${cy - s * .12} ${cx + s} ${cy}C${cx + s * .12} ${cy + s * .12} ${cx + s * .12} ${cy + s * .12} ${cx} ${cy + s}C${cx - s * .12} ${cy + s * .12} ${cx - s * .12} ${cy + s * .12} ${cx - s} ${cy}C${cx - s * .12} ${cy - s * .12} ${cx - s * .12} ${cy - s * .12} ${cx} ${cy - s}z`;
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs><clipPath id="sq"><path d="M512 100c236 0 300 0 356 56s56 120 56 356 0 300-56 356-120 56-356 56-300 0-356-56-56-120-56-356 0-300 56-356 120-56 356-56z"/></clipPath></defs>
  <g clip-path="url(#sq)"><rect width="1024" height="1024" fill="#0d0c0a"/><circle cx="512" cy="512" r="330" fill="#15130f"/></g>
  <path d="M512 100c236 0 300 0 356 56s56 120 56 356 0 300-56 356-120 56-356 56-300 0-356-56-56-120-56-356 0-300 56-356 120-56 356-56z" fill="none" stroke="rgba(242,238,229,.14)" stroke-width="3"/>
  <circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="#2b2925" stroke-width="58"/>
  <path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 1 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" fill="none" stroke="#1f6b52" stroke-width="58" stroke-linecap="round"/>
  <path d="${spark(512, 512, 118)}" fill="#f6f3ed"/>
  <path d="${spark(C + (R + 84) * Math.cos(a1 * Math.PI / 180), C + (R + 84) * Math.sin(a1 * Math.PI / 180), 40)}" fill="#5fae8f"/>
</svg>`;
const tray = (s) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 22 22"><path d="M11 3.2A7.8 7.8 0 1 0 18.6 9.3" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round"/><path d="${spark(11, 11, 3.6)}" fill="#000"/></svg>`;
(async () => {
  fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true }); fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'build', 'icon.svg'), icon);
  const b = await chromium.launch();
  const shot = async (svg, w, file) => { const p = await b.newPage({ viewport: { width: w, height: w } }); await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${w}px}</style>${svg}`); await p.screenshot({ path: file, omitBackground: true }); await p.close(); };
  await shot(icon, 1024, path.join(ROOT, 'build', 'icon.png'));
  await shot(tray(22), 22, path.join(ROOT, 'assets', 'trayTemplate.png'));
  await shot(tray(44), 44, path.join(ROOT, 'assets', 'trayTemplate@2x.png'));
  await b.close();
  execFileSync('python3', ['-I', path.join(__dirname, 'icns.py'), path.join(ROOT, 'build', 'icon.png'), path.join(ROOT, 'build', 'icon.icns')], { stdio: 'inherit' });
  console.log('icon written');
})();
