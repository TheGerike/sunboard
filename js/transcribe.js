// Eljátszott hangokból dal: ütemrács, hangnem, kezek. Külső szolgáltatás nélkül, helyben fut.
import { assignHandsBySplit } from '../vendor/openkeys/hands.js';

const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
export const mod = (a, b) => ((a % b) + b) % b;
/** Az előjegyzések száma (kereszt +, bé −) egy dúr alaphanghoz; −5…6. */
export const fifthsOf = pc => mod(pc * 7 + 5, 12) - 5;

/** Hangnem a hangok hosszából (Krumhansl–Kessler), a záróhang külön számít. */
export function findKey(notes) {
  const w = Array(12).fill(0); let last = notes[0];
  for (const n of notes) { w[mod(n.m, 12)] += n.d; if (n.h !== 'L' && (last.h === 'L' || n.b >= last.b)) last = n; }
  const corr = (p, t) => { const x = w.map((_, i) => w[mod(i + t, 12)]), mx = x.reduce((a, b) => a + b) / 12, mp = p.reduce((a, b) => a + b) / 12; let a = 0, b = 0, c = 0; x.forEach((v, i) => { a += (v - mx) * (p[i] - mp); b += (v - mx) ** 2; c += (p[i] - mp) ** 2; }); return a / Math.sqrt(b * c || 1); };
  let best = { s: -9 };
  for (let t = 0; t < 12; t++) for (const mode of ['major', 'minor']) {
    const s = corr(mode === 'major' ? MAJ : MIN, t) + (mod(last.m, 12) === t ? .18 : 0) - Math.abs(fifthsOf(mode === 'major' ? t : mod(t + 3, 12))) * .03;
    if (s > best.s) best = { s, mode, fifths: fifthsOf(mode === 'major' ? t : mod(t + 3, 12)) };
  }
  // ha kevesebb előjegyzéssel is minden hang leírható, azt választjuk
  const pcs = [...w.keys()].filter(i => w[i] > 0); let f = best.fifths;
  while (f && pcs.every(p => [0, 2, 4, 5, 7, 9, 11].includes(mod(p - (f - Math.sign(f)) * 7, 12)))) f -= Math.sign(f);
  return { fifths: f, mode: best.mode };
}

const GRIDS = [2, 4, 3];   // nyolcad, tizenhatod, triola
/**
 * played: [{midi, start, dur, vel}] másodpercben, a 0 az első ütem egye. opts: {bpm, beats: ütemenkénti negyedek}
 * Vissza: {bpm, beats, fifths, mode, notes: [{m, b, d, h}]} vagy null, ha nem szólt semmi.
 */
export function transcribe(played, { bpm, beats = 4 }) {
  const spb = 60 / bpm;
  let N = played.filter(n => !(n.dur < .05 && (n.vel ?? 64) < 20)).map(n => ({ m: n.midi, t: n.start, e: n.start + n.dur })).sort((a, b) => a.t - b.t || a.m - b.m);
  if (!N.length) return null;
  // egyszerre leütött hangok egy időpontra
  const G = [];
  for (const n of N) { const g = G.at(-1); if (g && n.t - g.t0 < .07 && !g.n.some(x => x.m === n.m)) g.n.push(n); else G.push({ t0: n.t, n: [n] }); }
  for (const g of G) g.b = g.n.reduce((s, n) => s + n.t, 0) / g.n.length / spb;
  // aki végig kicsit késik vagy siet, azt a rácshoz toljuk
  let x = 0, y = 0; for (const g of G) { x += Math.cos(4 * Math.PI * g.b); y += Math.sin(4 * Math.PI * g.b); }
  const off = Math.hypot(x, y) / G.length > .5 ? Math.atan2(y, x) / (4 * Math.PI) : 0;
  for (const g of G) g.b -= off;
  // negyedenként a legegyszerűbb rács, amelyre a hangok ráillenek
  const cells = new Map(); for (const g of G) { const c = Math.floor(g.b + .125); cells.set(c, [...(cells.get(c) || []), g]); }
  for (const gs of cells.values()) {
    const cost = GRIDS.map(k => gs.reduce((s, g) => s + (g.b - Math.round(g.b * k) / k) ** 2, 0) / gs.length);
    const clash = GRIDS.map(k => new Set(gs.map(g => Math.round(g.b * k))).size < gs.length);
    let k = 2; if (clash[0] || cost[0] - cost[1] > .02) k = 4;
    if (gs.length > 2 && !clash[2] && cost[2] < cost[0] - .008 && cost[2] < cost[1] - .004) k = 3;
    for (const g of gs) g.q = Math.round(g.b * k) / k;
  }
  // rácsra került hangok; ha kettő mégis egybeesik, a későbbi eggyel arrébb kerül
  G.sort((a, b) => a.b - b.b); G.forEach((g, i) => { if (i && g.q <= G[i - 1].q) g.q = G[i - 1].q + .25; });
  const first = G[0].q, shift = -Math.floor(first / beats + 1e-6) * beats;
  let out = G.flatMap(g => g.n.map(n => ({ m: n.m, b: g.q + shift || 0, r: n.e / spb - off - g.b })));
  // kezek: egyetlen dallam végig a jobb kézé
  const ms = out.map(n => n.m), mono = G.every(g => g.n.length === 1);
  if (mono && Math.max(...ms) - Math.min(...ms) <= 17) out.forEach(n => n.h = 'R');
  else { const t = out.map(n => ({ midi: n.m, startBeat: n.b, hand: 'unknown', n })); assignHandsBySplit(t, 60); t.forEach(q => q.n.h = q.hand); if (out.every(n => n.h === 'L')) out.forEach(n => n.h = 'R'); }
  for (const h of ['R', 'L']) {
    const S = [...new Set(out.filter(n => n.h === h).map(n => n.b))].sort((a, b) => a - b);
    for (const n of out) if (n.h === h) {
      const nx = S[S.indexOf(n.b) + 1], gap = nx === undefined ? Infinity : nx - n.b;
      n.d = n.r > gap * .3 ? gap : Math.min(gap, Math.max(.5, Math.round(n.r * 2) / 2));
      if (gap === Infinity) { const rest = beats - mod(n.b, beats); n.d = n.r > rest * .4 ? rest : Math.max(.5, Math.round(n.r * 2) / 2); }   // a záróhang kitölti az ütemet
    }
  }
  out = out.map(({ m, b, d, h }) => ({ m, b, d, h }));
  return { bpm, beats, ...findKey(out), notes: out };
}
