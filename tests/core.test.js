import test from 'node:test';
import assert from 'node:assert/strict';
import { transcribe } from '../js/transcribe.js';
import { LEVELS, arrange, stages, slice } from '../js/levels.js';
import { SONGS } from '../js/songs.js';
import { exportMusicXml } from '../vendor/openkeys/export-musicxml.js';
import { WaitFollower } from '../vendor/openkeys/wait.js';

let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647 - .5;
const play = (song, { bpm = song.bpm, jit = 0, late = 0, hold = .85 } = {}) => song.notes.map(n => ({ midi: n.m, start: n.b * 60 / bpm + late + rnd() * 2 * jit, dur: Math.max(.08, n.d * 60 / bpm * hold), vel: 70 }));
const flat = N => N.map(n => [n.m, n.b, n.d]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);

test('metronómra játszva minden kezdő dal pontosan visszajön, gyerekes pontatlansággal és késéssel is', () => {
  for (const song of SONGS) for (const o of [{}, { jit: .03, late: .06 }, { jit: .05, late: -.03, hold: .7 }]) {
    const t = transcribe(play(song, o), song);
    assert.deepEqual(flat(t.notes), flat(song.notes), song.id + JSON.stringify(o));
    assert.deepEqual([t.fifths, t.mode], [song.fifths, 'major'], song.id);
  }
});
test('üres vagy csak véletlen érintés: nincs dal', () => { assert.equal(transcribe([], { bpm: 80 }), null); assert.equal(transcribe([{ midi: 60, start: 0, dur: .02, vel: 5 }], { bpm: 80 }), null); });
test('egyetlen hang is érvényes', () => { const t = transcribe([{ midi: 60, start: 0, dur: .5, vel: 60 }], { bpm: 80 }); assert.equal(t.notes.length, 1); assert.ok(arrange(t, LEVELS[3]).measures.length); });
test('felütés és késői kezdés az ütemrácson marad', () => {
  const t = transcribe([{ midi: 67, start: -.6, dur: .5 }, { midi: 72, start: 0, dur: .5 }], { bpm: 100, beats: 4 }); assert.deepEqual(t.notes.map(n => n.b), [3, 4]);
  const u = transcribe([{ midi: 67, start: 4.8, dur: .5 }, { midi: 72, start: 5.4, dur: .5 }], { bpm: 100, beats: 4 }); assert.deepEqual(u.notes.map(n => n.b), [0, 1]);
});
test('a szintek betartják a saját határaikat, és minden kottának van értelme', () => {
  const extra = { id: 'nehez', bpm: 90, beats: 4, fifths: -4, mode: 'minor', notes: Array.from({ length: 40 }, (_, i) => ({ m: 53 + (i * 7) % 31, b: i * .25, d: .25, h: 'R' })) };
  for (const song of [...SONGS, extra]) LEVELS.forEach((L, i) => {
    const a = arrange(song, L), r = a.notes.filter(n => n.hand === 'R'), m = r.map(n => n.midi), tag = song.id + ' ' + L.name;
    assert.ok(r.length, tag); assert.ok(Math.max(...m) - Math.min(...m) <= L.span, tag); assert.ok(Math.abs(a.keySignatures[0].fifths) <= L.fifths, tag);
    if (i < 3) for (const n of r) assert.ok(Math.abs(n.startBeat / L.grid % 1) < .01, tag + ' rács');
    if (!i) assert.ok(a.notes.every(n => n.hand === 'R'), tag); else assert.ok(a.notes.some(n => n.hand === 'L'), tag + ' bal kéz');
    const lo = a.notes.filter(n => n.hand === 'L'); if (i && i < 3) for (const l of lo) assert.ok(l.midi < Math.min(...m), tag + ' keresztezés');
    assert.ok(r.every((n, j) => !r[j + 1] || r[j + 1].startBeat === n.startBeat || n.startBeat + n.durationBeats <= r[j + 1].startBeat + .001), tag + ' átfedés');
    assert.match(exportMusicXml(a), /<\/score-partwise>$/);
  });
});
test('az 1. szint csak súlytalan átmenőhangot hagyhat el, és a dallam nagy része megmarad', () => {
  for (const x of SONGS) { const r = x.notes.filter(n => n.h === 'R'), a = arrange(x, LEVELS[0]).notes; assert.ok(a.length >= r.length * .8, x.id); assert.ok(a.length >= r.filter(n => n.b % 1 === 0).length, x.id); }
});
test('a szakaszok lefedik a dalt, és végigjátszhatók', () => {
  for (const x of SONGS) for (const L of LEVELS) { const a = arrange(x, L), st = stages(a); assert.deepEqual(st.at(-1), [0, a.measures.length]);
    for (const [f, t] of st) { const p = slice(a, f, t), w = new WaitFollower(p.notes, { chordWindow: .4, isHeld: () => false, minConfidence: 0, loop: false }); let c = 0, i = 0;
      while (!w.done && i++ < 999) { c += .5; for (const n of [...w.current.notes]) w.onNote({ kind: 'noteOn', midi: n.midi, time: c, confidence: 1 }); }
      assert.ok(w.done, x.id); assert.ok(w.finish().results.every(q => q.verdict === 'perfect')); } }
});
test('egy dalrészlet nem kerül feleslegesen más hangnembe', () => {
  const s = transcribe(play({ bpm: 104, notes: SONGS[0].notes.slice(0, 12) }), { bpm: 104, beats: 2 });
  assert.equal(s.fifths, 0);
  assert.deepEqual(arrange(s, LEVELS[0]).notes.map(n => n.midi), SONGS[0].notes.slice(0, 12).map(n => n.m));
  assert.deepEqual(arrange({ ...s, fifths: 1 }, LEVELS[0]).notes.map(n => n.midi), SONGS[0].notes.slice(0, 12).map(n => n.m));
});
