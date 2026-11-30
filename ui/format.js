/* Sizes and ages in plain words, shared by the pages (window.Fmt) and the main process and tests (require).
   Decimal units, like Finder: 1 KB = 1000 bytes. */
(function (root) {
  'use strict';
  const U = ['bytes', 'KB', 'MB', 'GB', 'TB', 'PB'];
  function size(b) {
    b = Number(b); if (!isFinite(b) || b <= 0) return 'Zero KB';
    if (b < 1000) return b === 1 ? '1 byte' : Math.round(b) + ' bytes';
    let i = 0; while (b >= 1000 && i < U.length - 1) { b /= 1000; i++; }
    const d = b >= 100 || i === 1 ? 0 : b >= 10 ? 1 : 2;
    let s = String(parseFloat(b.toFixed(d)));
    if (s === '1000' && i < U.length - 1) { s = '1'; i++; }
    return s + ' ' + U[i];
  }
  // a number and a unit apart, for the serif headline that counts up
  function parts(b) { const s = size(b); const m = /^([\d.]+)\s(.+)$/.exec(s); return m ? { n: +m[1], unit: m[2], text: s } : { n: 0, unit: 'KB', text: s }; }
  function count(n, one, many) { n = Math.round(Number(n) || 0); return n.toLocaleString('en-US') + ' ' + (n === 1 ? one : (many || one + 's')); }
  function ago(ms, now) {
    const d = Math.max(0, ((now || Date.now()) - ms) / 86400000);
    if (d < 1) return 'today'; if (d < 2) return 'yesterday'; if (d < 30) return Math.floor(d) + ' days ago';
    if (d < 365) { const m = Math.floor(d / 30.4); return m === 1 ? 'a month ago' : m + ' months ago'; }
    const y = Math.floor(d / 365); return y === 1 ? 'a year ago' : y + ' years ago';
  }
  const api = { size, parts, count, ago };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Fmt = api;
})(typeof window !== 'undefined' ? window : globalThis);
