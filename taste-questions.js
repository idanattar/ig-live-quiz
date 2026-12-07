// "הטעם של הכיתה": 10 שאלות בלי תשובה נכונה.
// 1–5 הצהרה (מי אני), 6–10 בחירה (אחרי מי היית עוקב). כל אפשרות בחירה מתויגת כדי למדוד עקביות:
//   u: החשבון בנתונים · il: ישראלי? · big: 3 כוכב־על (100M+), 2 מפורסם (10M–100M), 1 בינוני (1M–10M), 0 קטן (<1M)
//   cat: תחום מתוך שאלה 2 (0 מוזיקה, 1 קולנוע, 2 ספורט, 3 מותגים) · th: תחום מפתיע מתוך שאלה 5 (0 אמנות ועיצוב, 1 מדע וטבע, 2 אופנה, 3 פוליטיקה)
window.TASTE = [
  { kind: 'guess', q: 'נחשו: כמה מהכיתה יבחרו כמוך?', short: 'ניחוש',
    o: ['כמעט כולם', 'רובם', 'מעטים', 'כמעט אף אחד'] },
  { kind: 'rank', q: 'דרג: באיזה תחום אתה הכי מבין?', short: 'במה אני מבין',
    o: ['מוזיקה', 'קולנוע וטלוויזיה', 'ספורט', 'מותגים'] },
  { kind: 'decl', axis: 'place', q: 'את מי יותר מעניין לך לראות?', short: 'ישראל או העולם',
    o: ['רק ישראלים', 'בעיקר ישראלים', 'בעיקר מהעולם', 'רק מהעולם'] },
  { kind: 'decl', axis: 'size', q: 'אחרי מי אתה עוקב בעיקר?', short: 'גודל',
    o: ['כוכבי־על', 'מפורסמים', 'חשבונות בינוניים', 'חשבונות קטנים ונישתיים'] },
  { kind: 'decl', axis: 'theme', q: 'מהתחומים המפתיעים, מה הכי מעניין אותך?', short: 'תחום מפתיע',
    o: ['אמנות ועיצוב', 'מדע וטבע', 'אופנה', 'פוליטיקה וחדשות'] },
  { kind: 'pick', q: 'אחרי מי היית עוקב?', short: 'מוזיקה וספורט',
    o: ['טיילור סוויפט', 'ליאו מסי', 'נועה קירל', 'מכבי חיפה'],
    t: [{ u: 'taylorswift', il: 0, big: 3, cat: 0 }, { u: 'leomessi', il: 0, big: 3, cat: 2 }, { u: 'noakirel', il: 1, big: 1, cat: 0 }, { u: 'maccabihaifafc', il: 1, big: 0, cat: 2 }] },
  { kind: 'pick', q: 'אחרי מי היית עוקב?', short: 'קולנוע ומותגים',
    o: ['זנדאיה', 'Nike', 'בר רפאלי', 'Waze'],
    t: [{ u: 'zendaya', il: 0, big: 3, cat: 1 }, { u: 'nike', il: 0, big: 3, cat: 3 }, { u: 'barrefaeli', il: 1, big: 1, cat: 1 }, { u: 'waze', il: 1, big: 0, cat: 3 }] },
  { kind: 'pick', q: 'אחרי מי היית עוקב?', short: 'מדע, אופנה ועיצוב',
    o: ['National Geographic', 'Gucci', 'מכון ויצמן', 'בצלאל'],
    t: [{ u: 'natgeo', il: 0, big: 3, th: 1 }, { u: 'gucci', il: 0, big: 2, th: 2 }, { u: 'weizmanninstitute', il: 1, big: 0, th: 1 }, { u: 'bezalel_academy', il: 1, big: 0, th: 0 }] },
  { kind: 'pick', q: 'אחרי מי היית עוקב?', short: 'אמנות, עיצוב ומדע',
    o: ['Banksy', 'Architectural Digest', 'NASA', 'Vogue'],
    t: [{ u: 'banksy', il: 0, big: 2, th: 0 }, { u: 'archdigest', il: 0, big: 2, th: 0 }, { u: 'nasa', il: 0, big: 3, th: 1 }, { u: 'voguemagazine', il: 0, big: 2, th: 2 }] },
  { kind: 'pick', q: 'אחרי מי היית עוקב?', short: 'מישראל',
    o: ['גל גדות', 'יובל נח הררי', 'הטכניון', 'בנימין נתניהו'],
    t: [{ u: 'gal_gadot', il: 1, big: 3, cat: 1 }, { u: 'yuval_noah_harari', il: 1, big: 1 }, { u: 'technion.israel', il: 1, big: 0, th: 1 }, { u: 'b.netanyahu', il: 1, big: 1, th: 3 }] }
];

// ---------- analysis (shared by the host screen) ----------
// A: { uid: { q: {a, ranking} } }  → per player: consistency, sameness, twin; class: agreement per question, uniformity.
window.TasteAnalyze = function (A, names) {
  const T = window.TASTE, ids = Object.keys(A).filter(u => Object.keys(A[u]).length >= 6);
  const val = (u, q) => A[u][q] ? A[u][q].a : null;
  // which question answers count for "same as the class": 1..9 (the guess itself is excluded)
  const CMP = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const counts = T.map((t, q) => { const c = [0, 0, 0, 0]; ids.forEach(u => { const v = val(u, q); if (v != null) c[v]++; }); return c; });
  const agreement = counts.map(c => { const n = c.reduce((x, y) => x + y, 0); return n ? Math.max(...c) / n : 0; });
  const sim = (u, v) => { let s = 0, n = 0; CMP.forEach(q => { const a = val(u, q), b = val(v, q); if (a != null && b != null) { n++; if (a === b) s++; } }); return n ? s / n : 0; };
  const per = {};
  ids.forEach(u => {
    // how much of the class chose like you, on average
    let ss = 0, sn = 0;
    CMP.forEach(q => { const a = val(u, q); if (a == null) return; const n = counts[q].reduce((x, y) => x + y, 0) - 1; if (n > 0) { ss += (counts[q][a] - 1) / n; sn++; } });
    const same = sn ? ss / sn : 0;
    const guess = val(u, 0), real = same >= .6 ? 0 : same >= .35 ? 1 : same >= .15 ? 2 : 3;
    // consistency: what you said (2–5) vs what you picked (6–10)
    const picks = [5, 6, 7, 8, 9].map(q => A[u][q] ? T[q].t[A[u][q].a] : null).filter(Boolean);
    const lines = [], parts = [];
    const pl = val(u, 2);
    if (pl != null && picks.length) {
      const target = [1, .75, .25, 0][pl], ilShare = picks.filter(p => p.il).length / picks.length;
      parts.push(1 - Math.abs(ilShare - target));
      lines.push({ k: 'place', said: T[2].o[pl], did: picks.filter(p => p.il).length + ' מתוך ' + picks.length + ' בחירות ישראליות', ok: Math.abs(ilShare - target) <= .3 });
    }
    const sz = val(u, 3);
    if (sz != null && picks.length) {
      const want = 3 - sz, d = picks.reduce((x, p) => x + Math.abs(p.big - want), 0) / picks.length;
      parts.push(1 - d / 3);
      const bigN = picks.filter(p => p.big >= 2).length;
      lines.push({ k: 'size', said: T[3].o[sz], did: bigN + ' מתוך ' + picks.length + ' חשבונות ענקיים או מפורסמים', ok: d <= 1 });
    }
    const rk = A[u][1] && A[u][1].ranking;
    let tOk = 0, tN = 0;
    if (rk) [5, 6].forEach(q => { const r = A[u][q]; if (!r) return; const mine = T[q].t[r.a].cat, other = T[q].t.find(x => x.cat !== mine).cat; tN++; if (rk.indexOf(mine) < rk.indexOf(other)) tOk++; });
    const th = val(u, 4);
    if (th != null) [7, 8, 9].forEach(q => { const r = A[u][q]; if (!r || !T[q].t.some(x => x.th === th)) return; tN++; if (T[q].t[r.a].th === th) tOk++; });
    if (tN) { parts.push(tOk / tN); lines.push({ k: 'taste', said: (rk ? T[1].o[rk[0]] : '') + (th != null ? ' · ' + T[4].o[th] : ''), did: tOk + ' מתוך ' + tN + ' בחירות תואמות את התחומים שבחרת', ok: tOk / tN >= .5 }); }
    const consistency = parts.length ? parts.reduce((x, y) => x + y, 0) / parts.length : null;
    // twin
    let twin = null, tw = -1; ids.forEach(v => { if (v === u) return; const s = sim(u, v); if (s > tw) { tw = s; twin = v; } });
    per[u] = { same, guess, real, consistency, lines, twin: twin ? { name: (names && names[twin]) || '', sim: tw } : null };
  });
  // groups for the class graph
  const links = []; ids.forEach((u, i) => ids.slice(i + 1).forEach(v => { const s = sim(u, v); if (s >= .5) links.push({ s: u, t: v, w: s }); }));
  let pairS = 0, pairN = 0; ids.forEach((u, i) => ids.slice(i + 1).forEach(v => { pairS += sim(u, v); pairN++; }));
  return { ids, counts, agreement, per, links, uniformity: pairN ? pairS / pairN : 0 };
};
