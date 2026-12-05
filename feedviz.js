/* מאחורי הקלעים של הפיד: משותף לפיד (ריצה אחת, חי) ולדשבורד (כל הריצות).
   view = { name, u, cat, country, rank, mode, dwell, like, reason }  mode: rank | fy | self | cat | size | break */
(function () {
  const CATS = ['מוזיקה','קולנוע וטלוויזיה','ספורט','מותגים וחברות','אופנה ויופי','אנשי ציבור','מדיה','יוצרי תוכן','אחר'];
  const CCOL = ['#ff5fa8','#be46ff','#4f8dff','#f3b860','#ff8a5c','#5fd3c6','#9aa4d6','#b6f06a','#8d95b8'];
  const MODE = {
    rank:  { l: 'לפי הדירוג', c: '#8d95b8' },
    fy:    { l: 'האלגוריתם בחר', c: '#be46ff' },
    break: { l: 'שבירת בועה', c: '#ff5fa8' },
    self:  { l: 'בחרת במפה', c: '#4fd1a5' },
    cat:   { l: 'בחרת: לפי תחום', c: '#f3b860' },
    size:  { l: 'בחרת: לפי עוקבים', c: '#e8ebf7' }
  };
  const YOU = m => m === 'self' || m === 'cat' || m === 'size';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const short = (s, n) => { s = String(s || '').split('|')[0].trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  /* diversity of the last 12 posts (same formula as the feed's meter) */
  function divAt(views, i) {
    const last = views.slice(Math.max(0, i - 11), i + 1); if (last.length < 3) return 1;
    const c = {}, g = {}; last.forEach(v => { c[v.cat] = (c[v.cat] || 0) + 1; const k = v.country === 'IL' ? 'IL' : v.country || '?'; g[k] = (g[k] || 0) + 1; });
    const H = m => { const t = Object.values(m).reduce((s, x) => s + x, 0); return -Object.values(m).reduce((s, x) => s + x / t * Math.log(x / t), 0); };
    return Math.max(.03, Math.min(1, .6 * H(c) / Math.log(Math.min(9, last.length)) + .4 * H(g) / Math.log(Math.min(12, last.length))));
  }
  const curve = views => views.map((_, i) => Math.round(divAt(views, i) * 100));

  function stats(views) {
    const n = views.length, you = views.filter(v => YOU(v.mode)).length, algo = views.filter(v => v.mode === 'fy' || v.mode === 'break').length;
    const dw = views.map(v => v.dwell || 0);
    const cv = curve(views);
    return { n, you, algo, likes: views.filter(v => v.like).length, avg: n ? dw.reduce((s, x) => s + x, 0) / n / 1000 : 0, last: cv.length ? cv[cv.length - 1] : 100, min: cv.length ? Math.min(...cv) : 100 };
  }

  /* SVG line chart: diversity per post; dots coloured by who chose; hearts ringed */
  function curveSvg(runs, opts) {
    opts = opts || {};
    const W = 640, H = 220, L = 34, B = 26, T = 12, R = 10;
    const maxN = Math.max(10, ...runs.map(r => r.views.length));
    const x = i => L + i / (maxN - 1) * (W - L - R), y = v => T + (100 - v) / 100 * (H - T - B);
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="עקומת הבועה" style="width:100%;height:auto;display:block">';
    for (const v of [0, 25, 50, 75, 100]) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="rgba(141,149,184,.18)"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="11" fill="#8d95b8">' + v + '%</text>';
    s += '<text x="' + ((W + L) / 2) + '" y="' + (H - 4) + '" text-anchor="middle" font-size="11" fill="#8d95b8">פוסט מספר →</text>';
    runs.forEach((r, ri) => {
      const cv = curve(r.views); if (!cv.length) return;
      const faint = runs.length > 1 && !r.focus;
      s += '<polyline fill="none" stroke="' + (faint ? 'rgba(232,235,247,.22)' : '#e8ebf7') + '" stroke-width="' + (faint ? 1.4 : 2.2) + '" points="' + cv.map((v, i) => x(i) + ',' + y(v)).join(' ') + '"/>';
      if (!faint) r.views.forEach((v, i) => {
        s += '<circle cx="' + x(i) + '" cy="' + y(cv[i]) + '" r="' + (v.like ? 5.5 : 3.6) + '" fill="' + (MODE[v.mode] || MODE.fy).c + '"' + (v.like ? ' stroke="#ff5fa8" stroke-width="2.5"' : '') + '><title>' + esc((i + 1) + '. ' + short(v.name, 30) + ' · ' + (MODE[v.mode] || MODE.fy).l + ' · ' + cv[i] + '%') + '</title></circle>';
      });
    });
    return s + '</svg>';
  }
  const legend = () => '<div class="fv-leg">' + Object.values(MODE).map(m => '<span><i style="background:' + m.c + '"></i>' + m.l + '</span>').join('') + '<span><i style="background:transparent;border:2px solid #ff5fa8"></i>לב</span></div>';

  /* taste: what the views say about categories (weighted by stop time + hearts) */
  function taste(views) {
    const w = {}; let tot = 0;
    views.forEach(v => { const x = Math.max(.2, (v.dwell || 0) / 1500) + (v.like ? 2 : 0); w[v.cat] = (w[v.cat] || 0) + x; tot += x; });
    return Object.entries(w).sort((a, b) => b[1] - a[1]).map(([k, x]) => ({ k: +k, p: Math.round(x / tot * 100) }));
  }

  function runHtml(views, opts) {
    opts = opts || {};
    const st = stats(views), ts = taste(views);
    const kp = [[st.n, 'פוסטים'], [st.avg.toFixed(1) + 's', 'עצירה ממוצעת'], [st.likes, 'לבבות'], [st.n ? Math.round(st.you / st.n * 100) + '%' : '–', 'בחרת בעצמך'], [st.n ? Math.round(st.algo / st.n * 100) + '%' : '–', 'האלגוריתם בחר'], [st.last + '%', 'גיוון עכשיו']];
    return '<div class="fv">' +
      '<div class="fv-kpis">' + kp.map(k => '<div><b>' + esc(k[0]) + '</b><span>' + k[1] + '</span></div>').join('') + '</div>' +
      '<h3>עקומת הבועה</h3><p class="fv-sub">כמה מגוון היה מה שראית לאורך הגלילה. כשהקו יורד, הבועה נסגרת.</p>' + curveSvg([{ views, focus: true }]) + legend() +
      '<h3>מה הוא חושב שאתה אוהב</h3><p class="fv-sub">לפי כמה זמן עצרת ועל מה נתת לב.</p>' +
      '<div class="fv-bars">' + ts.slice(0, 6).map(t => '<div><span>' + CATS[t.k] + '</span><span class="b"><i style="width:' + t.p + '%;background:' + CCOL[t.k] + '"></i></span><span class="v">' + t.p + '%</span></div>').join('') + '</div>' +
      (opts.extra || '') +
      '<h3>כל הפוסטים</h3><ol class="fv-list">' + views.map((v, i) => {
        const m = MODE[v.mode] || MODE.fy;
        return '<li><span class="i">' + (i + 1) + '</span><span class="n"><i style="background:' + CCOL[v.cat] + '"></i>' + esc(short(v.name, 26)) + (v.like ? ' <em>♥</em>' : '') + '</span>' +
          '<span class="m" style="border-color:' + m.c + ';color:' + m.c + '">' + m.l + '</span>' +
          '<span class="d"><i style="width:' + Math.min(100, (v.dwell || 0) / 80) + '%"></i></span><span class="s">' + ((v.dwell || 0) / 1000).toFixed(1) + 's</span></li>';
      }).join('') + '</ol></div>';
  }

  const CSS = '.fv{display:grid;gap:12px;text-align:right}.fv h3{font:500 18px Rubik,Heebo,sans-serif;margin:10px 0 0}.fv-sub{margin:-8px 0 0;color:#8d95b8;font-size:13.5px}' +
    '.fv-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.fv-kpis div{background:#0c1124;border:1px solid #2a3256;border-radius:14px;padding:10px 12px}.fv-kpis b{display:block;font:700 22px Rubik,sans-serif;direction:ltr;text-align:right}.fv-kpis span{color:#8d95b8;font-size:12.5px}' +
    '.fv-leg{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;color:#8d95b8}.fv-leg i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-inline-end:5px;vertical-align:-1px}' +
    '.fv-bars{display:grid;gap:7px}.fv-bars div{display:grid;grid-template-columns:8em minmax(0,1fr) 3em;gap:10px;align-items:center;font-size:13.5px}.fv-bars .b{height:10px;border-radius:999px;background:#2a3256;overflow:hidden}.fv-bars .b i{display:block;height:100%;border-radius:inherit}.fv-bars .v{color:#8d95b8;text-align:left;font-variant-numeric:tabular-nums}' +
    '.fv-list{list-style:none;margin:0;padding:0;display:grid;gap:5px}.fv-list li{display:grid;grid-template-columns:1.8em minmax(0,1fr) auto 4em 2.8em;gap:8px;align-items:center;font-size:13px}.fv-list .i{color:#8d95b8;text-align:center}.fv-list .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fv-list .n i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-inline-end:6px}.fv-list em{color:#ff5fa8;font-style:normal}' +
    '.fv-list .m{font-size:11px;border:1px solid;border-radius:999px;padding:1px 8px;white-space:nowrap}.fv-list .d{height:6px;border-radius:999px;background:#2a3256;overflow:hidden}.fv-list .d i{display:block;height:100%;background:#e8ebf7;border-radius:inherit}.fv-list .s{color:#8d95b8;text-align:left;font-variant-numeric:tabular-nums}' +
    '@media(max-width:480px){.fv-list li{grid-template-columns:1.6em minmax(0,1fr) 3.6em 2.6em}.fv-list .m{display:none}}';
  if (typeof document !== 'undefined' && !document.getElementById('fv-css')) { const st = document.createElement('style'); st.id = 'fv-css'; st.textContent = CSS; document.head.appendChild(st); }

  window.FeedViz = { runHtml, curveSvg, legend, stats, curve, taste, MODE, CATS, CCOL, YOU };
})();
