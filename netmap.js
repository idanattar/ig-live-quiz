/* מפת קשרים + "מה השתלם לך": משותף לדשבורד, למסך המנחה ולטלפון. דורש d3. */
(function () {
  const CATS = ['מוזיקה','קולנוע וטלוויזיה','ספורט','מותגים וחברות','אופנה ויופי','אנשי ציבור','מדיה','יוצרי תוכן','אחר'];
  const CCOL = ['#ff5fa8','#be46ff','#4f8dff','#f3b860','#ff8a5c','#5fd3c6','#9aa4d6','#b6f06a','#8d95b8'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sec = ms => ms == null ? '–' : (ms / 1000).toFixed(1);
  const short = (s, n) => { s = String(s || '').split('|')[0].trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  /* M = { sel: [{uid,name}], ev: [...], ans: [...], rounds: [...] }  opts = { ghosts: true, empty: 'text', fontScale: 1 } */
  function draw(box, svgEl, tip, M, opts) {
    opts = opts || {};
    const fs = opts.fontScale || 1;
    const svg = d3.select(svgEl); svg.selectAll('*').remove();
    if (box._sim) box._sim.stop();
    const W = box.clientWidth || 800, H = box.clientHeight || 500;
    const ids = new Set(M.sel.map(p => p.uid));
    const ev = (M.ev || []).filter(e => ids.has(e.player));
    const pins = ev.filter(e => e.type === 'pin' && e.account);
    const cards = ev.filter(e => e.type === 'card_view' && e.account);
    const nodes = new Map(), links = [], seq = [], usedCats = new Set();
    for (const p of M.sel) if (ev.some(e => e.player === p.uid) || (M.ans || []).some(a => a.uid === p.uid))
      nodes.set('p:' + p.uid, { id: 'p:' + p.uid, kind: 'player', name: p.name || 'אני', r: 30 });
    for (const e of pins) {
      const id = 'a:' + e.account;
      if (!nodes.has(id)) nodes.set(id, { id, kind: 'acct', name: e.name || e.account, u: e.account, cat: e.cat, rank: e.rank, dwell: 0, by: new Set(), clicks: 0 });
      const n = nodes.get(id); n.clicks++; n.by.add(e.player); usedCats.add(e.cat);
    }
    for (const c of cards) { const n = nodes.get('a:' + c.account); if (n) n.dwell += c.dwell || 0; }
    const pairs = new Map();
    for (const e of pins) { const k = e.player + '|' + e.account; pairs.set(k, (pairs.get(k) || 0) + 1); }
    for (const [k, v] of pairs) { const i = k.indexOf('|'), pl = k.slice(0, i), ac = k.slice(i + 1); if (nodes.has('p:' + pl)) links.push({ source: 'p:' + pl, target: 'a:' + ac, w: v, kind: 'click' }); }
    for (const p of M.sel) {
      const s = pins.filter(e => e.player === p.uid);
      for (let i = 1; i < s.length; i++) if (s[i - 1].account !== s[i].account) seq.push({ source: 'a:' + s[i - 1].account, target: 'a:' + s[i].account, kind: 'seq' });
    }
    if (opts.ghosts !== false) for (const p of M.sel) {
      for (const a of (M.ans || []).filter(x => x.uid === p.uid)) {
        const r = (M.rounds || []).find(x => x.q === a.q); if (!r || a.a === r.correct) continue;
        for (const u of (r.accounts || []).slice(0, 2)) {
          if (pins.some(e => e.player === p.uid && e.account === u)) continue;
          const id = 'g:' + u;
          if (!nodes.has(id)) nodes.set(id, { id, kind: 'ghost', name: u, u, q: r.q + 1 });
          if (nodes.has('p:' + p.uid)) links.push({ source: 'p:' + p.uid, target: id, kind: 'ghost' });
        }
      }
    }
    const N = [...nodes.values()];
    if (opts.legend) opts.legend.innerHTML = [...usedCats].filter(c => c != null).map(c => '<span><i style="background:' + CCOL[c] + '"></i>' + CATS[c] + '</span>').join('') +
      (opts.ghosts !== false ? '<span><i style="border:1.5px dashed #8d95b8;background:transparent"></i>לא נבדק (מהשאלות שטעו בהן)</span>' : '');
    if (!N.some(n => n.kind === 'acct')) {
      svg.append('text').attr('x', W / 2).attr('y', H / 2).attr('text-anchor', 'middle').attr('fill', '#8d95b8').attr('font-size', 16 * fs).text(opts.empty || 'עוד אין לחיצות במפה.');
      if (!N.length) return;
    }
    const maxD = Math.max(1, ...N.filter(n => n.kind === 'acct').map(n => n.dwell));
    N.forEach(n => { if (n.kind === 'acct') n.r = 10 + Math.sqrt(n.dwell / maxD) * 24; if (n.kind === 'ghost') n.r = 9; });
    const defs = svg.append('defs');
    const lg = defs.append('linearGradient').attr('id', 'pg' + box.id).attr('x1', 0).attr('x2', 1).attr('y1', 0).attr('y2', 1);
    lg.append('stop').attr('offset', 0).attr('stop-color', '#6a3cff'); lg.append('stop').attr('offset', .5).attr('stop-color', '#be46ff'); lg.append('stop').attr('offset', 1).attr('stop-color', '#ff5fa8');
    defs.append('marker').attr('id', 'arw' + box.id).attr('viewBox', '0 0 10 10').attr('refX', 9).attr('refY', 5).attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto-start-reverse')
      .append('path').attr('d', 'M0,0 L10,5 L0,10 z').attr('fill', 'rgba(232,235,247,.45)');
    const g = svg.append('g');
    const zoom = d3.zoom().scaleExtent([.3, 3]).on('zoom', e => g.attr('transform', e.transform));
    svg.call(zoom);
    const all = links.concat(seq);
    const L = g.append('g').selectAll('path').data(all).join('path').attr('fill', 'none')
      .attr('stroke', d => d.kind === 'click' ? 'rgba(190,70,255,.5)' : d.kind === 'seq' ? 'rgba(232,235,247,.35)' : 'rgba(141,149,184,.35)')
      .attr('stroke-width', d => d.kind === 'click' ? 1.5 + d.w : 1.2)
      .attr('stroke-dasharray', d => d.kind === 'seq' ? '5 4' : d.kind === 'ghost' ? '2 4' : null)
      .attr('marker-end', d => d.kind === 'seq' ? 'url(#arw' + box.id + ')' : null);
    const G = g.append('g').selectAll('g').data(N).join('g').style('cursor', 'pointer');
    G.append('circle').attr('r', d => d.r)
      .attr('fill', d => d.kind === 'player' ? 'url(#pg' + box.id + ')' : d.kind === 'ghost' ? 'transparent' : CCOL[d.cat] || '#8d95b8')
      .attr('stroke', d => d.kind === 'ghost' ? '#8d95b8' : d.kind === 'player' ? '#fff' : 'rgba(12,17,36,.9)')
      .attr('stroke-width', d => d.kind === 'player' ? 2 : 1.5)
      .attr('stroke-dasharray', d => d.kind === 'ghost' ? '3 3' : null);
    G.append('text').text(d => d.kind === 'player' ? short(String(d.name).split(' ')[0], 9) : short(d.name, 18))
      .attr('text-anchor', 'middle').attr('dy', d => d.kind === 'player' ? 4 : d.r + 14 * fs)
      .attr('font-family', 'Rubik,Heebo,sans-serif').attr('font-size', 12 * fs)
      .attr('fill', d => d.kind === 'ghost' ? '#8d95b8' : '#e8ebf7').attr('paint-order', 'stroke').attr('stroke', '#0c1124').attr('stroke-width', 3);
    if (tip) {
      G.on('mousemove', (e, d) => {
        tip.classList.remove('hidden');
        const rect = box.getBoundingClientRect();
        tip.style.left = Math.max(0, Math.min(rect.width - 250, e.clientX - rect.left + 14)) + 'px'; tip.style.top = (e.clientY - rect.top + 14) + 'px';
        tip.innerHTML = d.kind === 'player' ? '<b>' + esc(d.name) + '</b>שחקן' :
          d.kind === 'ghost' ? '<b>@' + esc(d.u) + '</b>מהשאלה ' + d.q + ', שטעו בה. לא נבדק במפה.' :
          '<b>' + esc(d.name) + '</b>@' + esc(d.u) + ' · ' + esc(CATS[d.cat] || '') + (d.rank ? ' · מקום ' + d.rank.toLocaleString('he-IL') : '') +
          '<br>' + d.clicks + ' לחיצות · כרטיס פתוח ' + sec(d.dwell) + ' שנ׳' + (d.by.size > 1 ? ' · ' + d.by.size + ' שחקנים' : '');
      }).on('mouseleave', () => tip.classList.add('hidden'));
    }
    const sim = d3.forceSimulation(N)
      .force('link', d3.forceLink(all).id(d => d.id).distance(d => d.kind === 'seq' ? 90 : d.kind === 'ghost' ? 150 : 110).strength(d => d.kind === 'seq' ? .25 : .6))
      .force('charge', d3.forceManyBody().strength(d => d.kind === 'player' ? -500 : -180))
      .force('collide', d3.forceCollide().radius(d => d.r + 18))
      .force('x', d3.forceX(W / 2).strength(.05)).force('y', d3.forceY(H / 2).strength(.07))
      .stop();
    box._sim = sim;
    for (let i = 0; i < 320; i++) sim.tick();
    const tick = () => {
      L.attr('d', d => {
        const sx = d.source.x, sy = d.source.y, tx = d.target.x, ty = d.target.y;
        if (d.kind !== 'seq') return 'M' + sx + ',' + sy + 'L' + tx + ',' + ty;
        const dx = tx - sx, dy = ty - sy, len = Math.hypot(dx, dy) || 1, rt = d.target.r + 4;
        const ex = tx - dx / len * rt, ey = ty - dy / len * rt, mx = (sx + ex) / 2 - dy * .15, my = (sy + ey) / 2 + dx * .15;
        return 'M' + sx + ',' + sy + 'Q' + mx + ',' + my + ' ' + ex + ',' + ey;
      });
      G.attr('transform', d => 'translate(' + d.x + ',' + d.y + ')');
    };
    tick();
    const x0 = d3.min(N, d => d.x - d.r - 60), x1 = d3.max(N, d => d.x + d.r + 60);
    const y0 = d3.min(N, d => d.y - d.r - 20), y1 = d3.max(N, d => d.y + d.r + 30);
    const k = Math.min(1.6, W / (x1 - x0), H / (y1 - y0));
    svg.call(zoom.transform, d3.zoomIdentity.translate(W / 2 - k * (x0 + x1) / 2, H / 2 - k * (y0 + y1) / 2).scale(k));
    G.call(d3.drag().on('start', (e, d) => { if (!e.active) sim.alphaTarget(.2).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; }).on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }));
    sim.on('tick', tick);
  }

  /* "מה השתלם לך" לשחקן אחד. מחזיר רשימת תובנות {t: כותרת, d: הסבר, v: מספר גדול} */
  function insights(uid, D) {
    const rounds = D.rounds || [];
    const A = (D.answers || []).filter(a => a.uid === uid);
    const P = (D.picks || []).filter(k => k.uid === uid);
    const ok = a => { const r = rounds.find(x => x.q === a.q); return !!r && a.a === r.correct; };
    const out = [];
    if (!A.length) return out;
    // 1. התלבטות מול אינטואיציה
    const changed = A.filter(a => (a.changes || 0) > 0), stuck = A.filter(a => !(a.changes > 0));
    const cOk = changed.filter(ok).length, sOk = stuck.filter(ok).length;
    if (changed.length && stuck.length) {
      const rc = cOk / changed.length, rs = sOk / stuck.length;
      out.push(rc > rs
        ? { v: cOk + '/' + changed.length, t: 'ההתלבטות השתלמה לך', d: 'כשהחלפת סימון צדקת ב־' + cOk + ' מתוך ' + changed.length + '. כשנשארת עם הסימון הראשון, רק ' + sOk + ' מתוך ' + stuck.length + '.' }
        : rc < rs
        ? { v: sOk + '/' + stuck.length, t: 'האינטואיציה הראשונה שלך עדיפה', d: 'כשנשארת עם הסימון הראשון צדקת ב־' + sOk + ' מתוך ' + stuck.length + '. כשהחלפת, רק ' + cOk + ' מתוך ' + changed.length + '.' }
        : { v: '=', t: 'התלבטות לא שינתה כלום', d: 'צדקת באותו אחוז כשהחלפת וכשלא.' });
    } else if (!changed.length) {
      out.push({ v: '0', t: 'לא התלבטת אף פעם', d: 'בכל השאלות הלכת עם הסימון הראשון, וצדקת ב־' + sOk + ' מתוך ' + stuck.length + '.' });
    }
    // 2. ויתרת על תשובה נכונה / הצלת
    let lost = 0, saved = 0;
    for (const a of A) {
      const first = P.filter(k => k.q === a.q).sort((x, y) => x.ms - y.ms)[0];
      if (!first) continue;
      const r = rounds.find(x => x.q === a.q); if (!r) continue;
      if (first.a === r.correct && a.a !== r.correct) lost++;
      if (first.a !== r.correct && a.a === r.correct) saved++;
    }
    if (lost || saved) out.push({ v: saved + ' / ' + lost, t: 'הצלת ' + saved + ', ויתרת על ' + lost,
      d: (saved ? 'ב־' + saved + ' שאלות התחלת בטעות ותיקנת. ' : '') + (lost ? 'ב־' + lost + ' שאלות הסימון הראשון שלך היה נכון, והחלפת אותו.' : 'אף פעם לא עזבת תשובה נכונה.') });
    // 3. מהירות
    const C = A.filter(a => a.confirm != null).sort((x, y) => x.confirm - y.confirm);
    if (C.length >= 4) {
      const half = Math.floor(C.length / 2), fast = C.slice(0, half), slow = C.slice(C.length - half);
      const fOk = fast.filter(ok).length, slOk = slow.filter(ok).length;
      out.push(fOk > slOk ? { v: fOk + '/' + fast.length, t: 'כשענית מהר, צדקת יותר', d: 'בתשובות המהירות שלך: ' + fOk + ' מתוך ' + fast.length + ' נכונות. באיטיות: ' + slOk + ' מתוך ' + slow.length + '.' }
        : fOk < slOk ? { v: slOk + '/' + slow.length, t: 'לקחת זמן, וזה השתלם', d: 'בתשובות שלקחת עליהן זמן: ' + slOk + ' מתוך ' + slow.length + ' נכונות. במהירות: ' + fOk + ' מתוך ' + fast.length + '.' }
        : { v: sec(C[Math.floor(C.length / 2)].confirm) + 's', t: 'מהירות לא שינתה', d: 'צדקת באותה מידה בתשובות מהירות ואיטיות. הזמן החציוני שלך לבחירה: ' + sec(C[Math.floor(C.length / 2)].confirm) + ' שנ׳.' });
    }
    // 4. מה בדקת במפה מול מה שהפתיע
    const ev = (D.events || []).filter(e => e.player === uid && e.type === 'pin');
    if (ev.length) {
      const wrongAcc = new Set(A.filter(a => !ok(a)).flatMap(a => (rounds.find(x => x.q === a.q) || {}).accounts || []));
      const checked = new Set(ev.map(e => e.account).filter(u => wrongAcc.has(u)));
      out.push(checked.size
        ? { v: checked.size, t: 'חזרת לבדוק את מה שהפתיע אותך', d: 'במפה לחצת על ' + checked.size + ' חשבונות מהשאלות שטעית בהן, מתוך ' + new Set(ev.map(e => e.account)).size + ' שבדקת.' }
        : { v: new Set(ev.map(e => e.account)).size, t: 'הסקרנות הלכה למקום אחר', d: 'במפה בדקת ' + new Set(ev.map(e => e.account)).size + ' חשבונות, ואף אחד מהם לא היה מהשאלות שטעית בהן.' });
    }
    return out;
  }

  /* תובנה אחת לכל הכיתה (למסך המנחה) */
  function classInsight(D) {
    const rounds = D.rounds || [];
    const ok = a => { const r = rounds.find(x => x.q === a.q); return !!r && a.a === r.correct; };
    const A = D.answers || [];
    const ch = A.filter(a => a.changes > 0), st = A.filter(a => !(a.changes > 0));
    if (!ch.length || !st.length) return '';
    const rc = Math.round(ch.filter(ok).length / ch.length * 100), rs = Math.round(st.filter(ok).length / st.length * 100);
    return 'כשהחלפתם תשובה צדקתם ב־' + rc + '%. כשנשארתם עם הסימון הראשון: ' + rs + '%.';
  }

  window.IGNet = { draw, insights, classInsight, CATS, CCOL, esc, sec };
})();
