// Szintek és a szintre igazítás. Új szint: egy új sor a LEVELS listában; új szabály: egy új mező a FIELDS-ben és egy lépés az arrange-ben.
import { buildMeasures } from '../vendor/openkeys/tempo.js';
import { mod, fifthsOf } from './transcribe.js';

/** left: a bal kéz szerepe; span: a dallam terjedelme félhangban; fifths: legfeljebb hány előjegyzés; grid: a legrövidebb hang negyedben; thick: kettősfogások a dallam alatt */
export const LEVELS = [
  { name: 'Magocska', left: 'none', span: 12, fifths: 0, grid: 1, dots: 0 },
  { name: 'Hajtás', left: 'long', span: 12, fifths: 1, grid: .5, dots: 0 },
  { name: 'Bokor', left: 'steps', span: 19, fifths: 2, grid: .5, dots: 1 },
  { name: 'Nagy fa', left: 'full', span: 88, fifths: 6, grid: .25, dots: 1 },
  { name: 'Erdő', left: 'broken', span: 88, fifths: 6, grid: .25, dots: 1, thick: 1 },
  { name: 'Hegycsúcs', left: 'stride', span: 88, fifths: 6, grid: .25, dots: 1, thick: 2 }];
export const FIELDS = [
  ['left', 'Bal kéz', [['none', 'Pihen'], ['long', 'Hosszú hang'], ['steps', 'Egyszerű kíséret'], ['full', 'Teljes'], ['broken', 'Tört akkordok'], ['stride', 'Ugráló kíséret']]],
  ['thick', 'Jobb kéz', [[0, 'Dallam'], [1, 'Néhány kettősfogás'], [2, 'Akkordok']]],
  ['span', 'Dallam terjedelme', [[12, 'Egy oktáv'], [19, 'Másfél oktáv'], [88, 'Eredeti']]],
  ['fifths', 'Előjegyzés', [[0, 'Nincs'], [1, 'Legfeljebb 1'], [2, 'Legfeljebb 2'], [6, 'Eredeti']]],
  ['grid', 'Legrövidebb hang', [[1, 'Negyed'], [.5, 'Nyolcad'], [.25, 'Tizenhatod']]],
  ['dots', 'Pontozott ritmus', [[0, 'Nincs'], [1, 'Lehet']]]];

const MAJOR = [0, 2, 4, 5, 7, 9, 11], eps = 1e-6, onGrid = (b, g) => Math.abs(b / g - Math.round(b / g)) < .01;
const I = { major: [[0, 4, 7], [5, 9, 0], [7, 11, 2], [9, 0, 4]], minor: [[0, 3, 7], [5, 8, 0], [7, 11, 2], [3, 7, 10]] };

/** A dal kottája egy adott beállításhoz, az OpenKeys Score alakjában. */
export function arrange(song, set) {
  const rich = set.left === 'broken' || set.left === 'stride', full = rich || set.left === 'full', { beats, mode } = song;
  const R = song.notes.filter(n => n.h !== 'L'), L = song.notes.filter(n => n.h === 'L');
  // dallam: minden időpontban a legfelső hang; az eredeti szinten az akkordok is maradnak
  let mel = (R.length ? R : L).map(n => ({ ...n })).sort((a, b) => a.b - b.b || b.m - a.m);
  let low = (R.length ? L : []).map(n => ({ ...n })).sort((a, b) => a.b - b.b || a.m - b.m);
  if (!full) mel = mel.filter((n, i) => !i || n.b - mel[i - 1].b > eps);

  // hangnem: a legkisebb eltolás, amellyel elég kevés az előjegyzés
  let key = song.fifths, k = 0;
  if (Math.abs(key) > set.fifths) {
    // ha a hangok egy könnyebb hangnemben is módosítójel nélkül leírhatók, nem kell eltolni
    const pcs = [...new Set([...mel, ...low].map(n => mod(n.m, 12)))];
    for (let f = 0; f <= set.fifths; f++) for (const q of [f, -f]) if (Math.abs(key) > set.fifths && pcs.every(p => MAJOR.includes(mod(p - q * 7, 12)))) key = q;
  }
  if (Math.abs(key) > set.fifths) for (const t of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) { const f = fifthsOf(mod(key * 7 + t, 12)); if (Math.abs(f) <= set.fifths) { key = f; k = t; break; } }
  for (const n of [...mel, ...low]) n.m += k;

  // terjedelem: kényelmes fekvés, a kilógó hangok oktávval beljebb kerülnek
  if (set.span < 88 && mel.length) {
    const avg = mel.reduce((s, n) => s + n.m, 0) / mel.length, o = Math.round((68 - avg) / 12) * 12;
    mel.forEach(n => n.m += o);
    let best = { c: -1 };
    for (let lo = 57; lo <= 72; lo++) { const c = mel.filter(n => n.m >= lo && n.m <= lo + set.span).length - Math.abs(lo - 60) * .01; if (c > best.c) best = { c, lo }; }
    for (const n of mel) { while (n.m < best.lo) n.m += 12; while (n.m > best.lo + set.span) n.m -= 12; }
  }

  // ritmus: ha sok a túl rövid hang, az egész dal lassabb értékekkel íródik; ha kevés, azok igazodnak vagy kimaradnak
  let mul = 1; const g = set.grid;
  while (!full && mul < 4 && mel.filter(n => !onGrid(n.b * mul, g)).length > mel.length * .2) mul *= 2;
  for (const n of [...mel, ...low]) { n.b *= mul; n.d *= mul; }
  if (!full) {
    if (!set.dots) mel.forEach((n, i) => { const x = mel[i + 1]; if (x && Math.abs(x.b - n.b - 1.5) < eps && Math.abs((mel[i + 2]?.b ?? x.b + x.d) - x.b - .5) < eps) { x.b -= .5; x.d = 1; } });
    const used = new Set(mel.filter(n => onGrid(n.b, g)).map(n => Math.round(n.b / g)));
    mel = mel.filter(n => { if (onGrid(n.b, g)) return true; const a = Math.floor(n.b / g), c = n.b / g - a <= .5 ? [a, a + 1] : [a + 1, a], f = c.find(q => !used.has(q)); if (f === undefined) return false; used.add(f); n.b = f * g; return true; }).sort((a, b) => a.b - b.b);
    mel.forEach((n, i) => { const x = mel[i + 1], gap = x ? x.b - n.b : Infinity; n.d = Math.min(gap, Math.max(g, Math.round(n.d / g) * g)); if (gap - n.d < g + eps && gap <= beats) n.d = gap; });
  }
  const end = Math.max(...[...mel, ...low].map(n => n.b + n.d), beats), bars = Math.ceil(end / beats - .01), tonic = mod((key * 7) + (mode === 'minor' ? 9 : 0), 12);

  // bal kéz
  let left = [];
  if (set.left !== 'none' && mel.length) {
    if (rich) left = accompany(mel, low, { beats, bars, tonic, mode, stride: set.left === 'stride' });
    else if (full && low.length) left = low;
    else {
      const floor = Math.min(...mel.map(n => n.m)), fit = m => { while (m >= floor - 2 || m > 59) m -= 12; while (m < 41) m += 12; return m; };
      for (let b = 0; b < bars; b++) {
        const from = b * beats, inBar = q => q.b < from + beats - eps && q.b + q.d > from + eps;
        const own = low.filter(n => n.b >= from - eps && n.b < from + beats - eps);
        const sung = mel.filter(inBar); if (!sung.length && !own.length) continue;
        const chords = I[mode].map((c, i) => ({ c, s: sung.reduce((s, n) => s + (c.includes(mod(n.m - tonic, 12)) ? 1 : -.6) * Math.min(n.d, beats) * (Math.abs(n.b - from) < eps ? 1.6 : 1), 0) - i * .15 + ((b === 0 || b === bars - 1) && i === 0 ? 1.5 : 0) }));
        const ch = chords.sort((x, y) => y.s - x.s)[0].c, root = fit(48 + mod(tonic + ch[0], 12)), last = b === bars - 1;
        const len = beats, half = beats === 3 ? 1 : beats / 2;
        if (full) ch.forEach(q => left.push({ m: fit(root + mod(q - ch[0], 12)), b: from, d: len }));
        else if (own.length) {
          left.push({ m: fit(own[0].m), b: from, d: len });
          const two = own.find(n => n.b >= from + half - eps); if (set.left === 'steps' && !last && two) { left.at(-1).d = half; left.push({ m: fit(two.m), b: from + half, d: len - half }); }
        } else if (set.left === 'long' || last) left.push({ m: root, b: from, d: len });
        else { const five = root + 7 < floor - 1 ? root + 7 : root - 5; left.push({ m: root, b: from, d: half }, { m: five, b: from + half, d: len - half }); }
      }
      left = left.filter((n, i) => left.findIndex(x => x.m === n.m && x.b === n.b) === i);
    }
  }
  if (set.thick && mel.length) mel = thicken(mel, left, { beats, bars, tonic, mode, much: set.thick > 1 });
  const measures = buildMeasures([{ beat: 0, numerator: beats, denominator: 4 }], bars * beats);
  const notes = [...mel.map(n => ({ ...n, h: 'R' })), ...left.map(n => ({ ...n, h: 'L' }))].filter(n => n.m >= 21 && n.m <= 108).sort((a, b) => a.b - b.b || a.m - b.m)
    .map((n, i) => ({ id: 'n' + i, midi: n.m, startBeat: n.b, durationBeats: n.d, hand: n.h, measure: Math.min(bars - 1, Math.floor(n.b / beats + eps)) }));
  return { id: 'x', title: song.title || '', source: 'json', tempoMap: [{ beat: 0, bpm: Math.min(song.bpm * mul, 138) }], timeSignatures: [{ beat: 0, numerator: beats, denominator: 4 }], keySignatures: [{ beat: 0, fifths: key, mode }], measures, notes };
}

/** Akkord egy szakaszhoz: ami a legjobban illik az ott szóló hangokhoz. */
function chordAt(mel, low, from, to, tonic, mode, bias) {
  const on = [...mel, ...low].filter(n => n.b < to - eps && n.b + n.d > from + eps); if (!on.length) return null;
  const w = n => (Math.min(n.b + n.d, to) - Math.max(n.b, from)) * (Math.abs(n.b - from) < eps ? 1.6 : 1);
  return I[mode].map((c, i) => ({ c: c.map(q => mod(q + tonic, 12)), s: on.reduce((s, n) => s + (c.includes(mod(n.m - tonic, 12)) ? 1 : -.6) * w(n), 0) - i * .15 + (bias && !i ? 1.5 : 0) })).sort((x, y) => y.s - x.s)[0].c;
}
const segments = (beats, bars) => { const s = beats === 4 ? 2 : beats; return Array.from({ length: bars * beats / s }, (_, i) => [i * s, (i + 1) * s]); };

/** Mozgalmas bal kéz: tört akkordok vagy mély alaphang és felső akkord. A dal saját kísérete marad, ha legalább ilyen sűrű. */
function accompany(mel, low, { beats, bars, tonic, mode, stride }) {
  const out = []; let ch = null; const S = segments(beats, bars);
  if (!low.length && Math.min(...mel.map(n => n.m)) < 57) mel.forEach(n => n.m += 12);
  for (const [from, to] of S) {
    const sung = mel.filter(n => n.b < to - eps && n.b + n.d > from + eps); if (!sung.length && !low.some(n => n.b >= from - eps && n.b < to - eps)) continue;
    const last = to >= bars * beats - eps; ch = chordAt(mel, low, from, to, tonic, mode, !from || last) || ch; if (!ch) continue;
    const top = Math.max(48, Math.min(60, ...sung.map(n => n.m - 1))), T = ch.map(q => { let m = 60 + q; while (m >= top) m -= 12; return m; }).sort((a, b) => a - b), root = 36 + ch[0] + (ch[0] < 3 ? 12 : 0) >= T[0] ? 36 + ch[0] : 36 + ch[0] + (ch[0] < 3 ? 12 : 0);
    if (last) { out.push(...T.map(m => ({ m, b: from, d: to - from }))); continue; }
    if (stride) { const st = beats === 2 ? .5 : 1, up = T.filter(m => m > root); for (let b = from, i = 0; b < to - eps; b += st, i++) { if (beats === 3 ? !i : !(i % 2)) out.push({ m: root, b, d: st }); else out.push(...up.map(m => ({ m, b, d: st }))); } }
    else { const pat = beats === 3 ? [0, 1, 2, 1, 2, 1] : [0, 2, 1, 2]; for (let i = 0; i < (to - from) * 2; i++) out.push({ m: T[pat[i % pat.length]], b: from + i / 2, d: .5 }); }
  }
  const moments = N => new Set(N.map(n => n.b)).size;
  return low.length && moments(low) >= moments(out) ? low : out;
}

/** Kettősfogások: a hosszabb dallamhangok alá akkordhang kerül, kézbe eső távolságban. A meglévő akkordok maradnak. */
function thicken(mel, left, { beats, bars, tonic, mode, much }) {
  const out = [...mel], S = segments(beats, bars);
  for (const n of mel) {
    if (n.d < 1 - eps || !onGrid(n.b, 1) || mel.some(x => x !== n && Math.abs(x.b - n.b) < eps)) continue;
    const s = S.find(([a, b]) => n.b >= a - eps && n.b < b - eps), head = Math.abs(n.b - s[0]) < eps; if (!much && !head) continue;
    const ch = chordAt(mel, left, s[0], s[1], tonic, mode), under = Math.max(0, ...left.filter(x => x.b < n.b + n.d - eps && x.b + x.d > n.b + eps).map(x => x.m)), fit = [];
    for (let m = n.m - 3; m >= n.m - 9 && m > under; m--) if (ch.includes(mod(m, 12))) fit.push(m);
    for (const m of fit.slice(0, much && head ? 2 : 1)) out.push({ ...n, m });
  }
  return out.sort((a, b) => a.b - b.b || b.m - a.m);
}

/** Egy részlet önálló kottaként, [from, to) ütemek. */
export function slice(score, from, to) {
  const t0 = score.measures[from].startBeat, ms = score.measures.slice(from, to), t1 = ms.at(-1).startBeat + ms.at(-1).lengthBeats;
  return { ...score, measures: ms.map((m, i) => ({ ...m, index: i, number: i + 1, startBeat: m.startBeat - t0 })),
    notes: score.notes.filter(n => n.startBeat >= t0 - eps && n.startBeat < t1 - eps).map(n => ({ ...n, startBeat: n.startBeat - t0, durationBeats: Math.min(n.durationBeats, t1 - n.startBeat), measure: n.measure - from })) };
}

/** A tanulás menete: rövid részek, páronként összefűzve, a végén az egész. */
export function stages(score) {
  const bar = score.measures[0].lengthBeats, size = bar <= 2 ? 4 : 2, n = score.measures.length, out = [];
  const has = (a, b) => slice(score, a, b).notes.length;
  for (let i = 0; i < n; i += size) {
    let to = Math.min(n, i + size); if (n - to < size / 2) to = n;
    if (has(i, to)) out.push([i, to]); if (to === n) break;
  }
  const res = []; out.forEach((p, i) => { res.push(p); if (i % 2 && out.length > 2) res.push([out[i - 1][0], p[1]]); });
  if (out.length > 1) res.push([0, n]);
  return res;
}
