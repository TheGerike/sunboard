// Kész kotta betöltése a saját eszközről: MusicXML (.musicxml, .xml, .mxl) és MIDI. A fájl nem hagyja el a készüléket.
import { parseMusicXml } from '../vendor/openkeys/musicxml.js';
import { assignHandsBySplit } from '../vendor/openkeys/hands.js';
import { findKey } from './transcribe.js';

const grid = b => { const a = Math.round(b * 4) / 4, c = Math.round(b * 3) / 3; return Math.abs(a - b) <= Math.abs(c - b) + 1e-9 ? a : c; };
const err = m => Object.assign(new Error(m), { say: m });

export async function readScore(name, bytes) {
  const is = (...c) => c.every((x, i) => bytes[i] === x), title = name.replace(/\.[^.]*$/, '');
  if (is(0x4d, 0x54, 0x68, 0x64)) return midiSong(bytes, title);
  if (is(0x25, 0x50, 0x44, 0x46)) throw err('PDF-ből nem tudok kottát olvasni. MusicXML vagy MIDI fájl kell.');
  const xml = is(0x50, 0x4b) ? await unzip(bytes) : text(bytes);
  if (!/<score-partwise/.test(xml)) throw err('Ezt a fájlt nem ismerem. MusicXML vagy MIDI fájl kell.');
  const s = parseMusicXml(xml), t = s.timeSignatures[0], m0 = s.measures[0], len = t.numerator * 4 / t.denominator;
  return toSong({ title: s.title === 'Untitled' ? title : s.title, bpm: s.tempoMap[0].bpm, beats: len, pick: m0.lengthBeats < len - .01 ? len - m0.lengthBeats : 0,
    fifths: s.keySignatures[0].fifths, mode: s.keySignatures[0].mode, mixed: s.timeSignatures.length > 1, notes: s.notes.filter(n => !n.grace).map(n => ({ m: n.midi, b: n.startBeat, d: n.durationBeats, h: n.hand })) });
}
const text = b => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);

/** Közös alak: a játék negyedekben számol, egy ütem egész számú negyed; kezenként egy szólam. */
export function toSong({ title, bpm, beats, pick = 0, fifths, mode, mixed, notes }) {
  const k = Number.isInteger(beats) ? 1 : 2;   // 3/8 és társai: kétszeres értékekkel
  let N = notes.map(n => ({ m: n.m, b: grid((n.b + pick) * k), d: n.d * k, h: n.h, o: n.b })).sort((a, b) => a.o - b.o || a.m - b.m);
  if (!N.length) throw err('Ebben a fájlban nem találtam hangokat.');
  if (N.some(n => n.h !== 'L' && n.h !== 'R')) { const t = N.map(n => ({ midi: n.m, startBeat: n.b, hand: 'unknown', n })); assignHandsBySplit(t, 60); t.forEach(q => q.n.h = q.hand); }
  if (N.every(n => n.h === 'L')) N.forEach(n => n.h = 'R');
  const out = [];
  for (const h of ['R', 'L']) {
    const at = new Map(); for (const n of N) if (n.h === h) { const g = at.get(n.b); if (!g) at.set(n.b, [n]); else if (n.o - g[0].o < .06 && !g.some(x => x.m === n.m)) g.push(n); }
    const S = [...at.keys()].sort((a, b) => a - b);
    S.forEach((b, i) => { const gap = (S[i + 1] ?? Infinity) - b, d = Math.min(gap, Math.max(.25, ...at.get(b).map(n => grid(n.d)))); for (const n of at.get(b)) out.push({ m: n.m, b, d, h }); });
  }
  out.sort((a, b) => a.b - b.b || a.m - b.m);
  // az üres ütemek a dal elején kimaradnak
  const L = beats * k, skip = Math.floor(out[0].b / L + 1e-6) * L; for (const n of out) n.b -= skip;
  const f = findKey(out); if (fifths === undefined) ({ fifths, mode } = f); else if (f.fifths === fifths) mode = f.mode;
  return { title: title.trim().slice(0, 40) || 'Betöltött dal', bpm: Math.max(40, Math.min(200, Math.round(bpm * k))), beats: L, fifths: Math.max(-6, Math.min(6, fifths)), mode: mode || 'major', notes: out, file: 1, ...(mixed ? { mixed: 1 } : {}) };
}

function midiSong(b, title) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), div = v.getUint16(12); let p = 8 + v.getUint32(4), bpm = 0, sig = null, key, mixed = false; const lanes = new Map();
  if (div & 0x8000) throw err('Ezt a MIDI fájlt nem tudom ütemekre bontani.');
  for (let tr = 0; p + 8 <= b.length; tr++) {
    const id = v.getUint32(p), end = Math.min(b.length, p + 8 + v.getUint32(p + 4)); p += 8; if (id !== 0x4d54726b) { p = end; continue; }
    let t = 0, st = 0; const open = new Map(), vlq = () => { let x = 0, c; do { c = b[p++]; x = x * 128 + (c & 127); } while (c & 128 && p < end); return x; };
    while (p < end) {
      t += vlq(); if (b[p] & 128) st = b[p++];
      if (st === 0xff) { const ty = b[p++], l = vlq(); if (ty === 0x51 && !bpm) bpm = 6e7 / (b[p] << 16 | b[p + 1] << 8 | b[p + 2]); if (ty === 0x58) { const x = b[p] * 4 / 2 ** b[p + 1]; if (sig === null) sig = x; else if (sig !== x) mixed = true; } if (ty === 0x59 && !key) key = { fifths: v.getInt8(p), mode: b[p + 1] ? 'minor' : 'major' }; p += l; continue; }
      if (st >= 0xf0) { p += vlq(); continue; }
      const c = st & 15, m = b[p++], op = st >> 4; if (op === 12 || op === 13) continue; const x = b[p++]; if ((op !== 9 && op !== 8) || c === 9) continue;
      const k = c * 128 + m, o = open.get(k); if (o) { o.d = Math.max(.05, t / div - o.b); open.delete(k); }
      if (op === 9 && x) { const n = { m, b: t / div, d: .25 }, L = tr * 16 + c; open.set(k, n); lanes.set(L, [...(lanes.get(L) || []), n]); }
    }
    p = end;
  }
  // több sávnál a legmagasabb a jobb kéz, a legmélyebb a bal
  const avg = l => l.reduce((s, n) => s + n.m, 0) / l.length, T = [...lanes.values()].sort((x, y) => avg(y) - avg(x)); let notes = T[0] || [];
  if (T.length > 1) notes = [...T[0].map(n => ({ ...n, h: 'R' })), ...T.at(-1).map(n => ({ ...n, h: 'L' }))];
  return toSong({ title, bpm: bpm || 100, beats: sig || 4, mixed, ...(key || {}), notes });
}

/** A tömörített .mxl kibontása a böngésző saját eszközével. */
async function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), F = new Map(); let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw err('Ez a fájl sérült, nem tudom kibontani.');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i--;) { const n = v.getUint16(p + 28, true); F.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)), { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) }); p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
  const get = async f => { const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), d = b.subarray(s, s + f.size); return text(f.how ? new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : d); };
  const c = F.get('META-INF/container.xml'), root = c && /full-path="([^"]+)"/.exec(await get(c))?.[1], f = F.get(root) || F.get([...F.keys()].find(n => !n.startsWith('META-INF') && /\.(musicxml|xml)$/i.test(n)));
  if (!f) throw err('Ebben a fájlban nincs kotta.'); return get(f);
}
