// Zongora (Web MIDI), képernyő-billentyűk és hang.
const subs = new Set(), statusSubs = new Set();
export const held = new Set();
export const onKey = f => (subs.add(f), () => subs.delete(f));
export const onStatus = f => { statusSubs.add(f); f(piano); };
export const piano = { state: 'off', name: '', out: null };   // off | none (a böngésző nem tudja) | wait | on | denied
const tell = () => statusSubs.forEach(f => f(piano));
/** t: másodperc a performance.now() órán */
export function key(midi, on, vel = 80, t = performance.now(), screen = false) { on ? held.add(midi) : held.delete(midi); subs.forEach(f => f({ midi, on, vel, t: t / 1000, screen })); }

/** Egy csomag bájtjaiból a billentyűk: több üzenet, futó állapotbájt és közbeszúrt órajel is lehet benne. */
export function parseMidi(data) {
  const out = [], d = [...data].filter(x => x < 0xf8); let st = 0, i = 0;
  while (i < d.length) {
    if (d[i] >= 0x80) st = d[i++];
    if (st >= 0xf0 || !st) { while (i < d.length && d[i] < 0x80) i++; continue; }
    const c = st & 0xf0, n = c === 0xc0 || c === 0xd0 ? 1 : 2, x = d.slice(i, i + n);
    if (x.length < n) break;
    if (x.some(y => y >= 0x80)) { i += Math.max(0, x.findIndex(y => y >= 0x80)); continue; }
    if (c === 0x90 || c === 0x80) out.push([x[0], c === 0x90 && x[1] > 0, x[1]]);
    i += n;
  }
  return out;
}
/** Nem minden böngésző méri a performance.now() óráján az üzenetek idejét; ami nem hihető, helyette a mostani idő kell. */
export const sane = (ts, at) => ts > 0 && ts <= at + 5 && at - ts < 1000 ? ts : at;
let acc = null; const last = new Map();
function ports() {
  const ins = [...acc.inputs.values()].filter(p => p.state !== 'disconnected');
  for (const p of ins) p.onmidimessage = e => {
    const t = sane(e.timeStamp, performance.now());
    for (const [m, on, v] of parseMidi(e.data)) {
      if (on) { const l = last.get(m); if (l && l.p !== p && t - l.t < 40) continue; last.set(m, { p, t }); }   // két néven látszó zongora: egy leütés egyszer számít
      key(m, on, v, t);
    }
  };
  const was = piano.state; piano.name = ins.map(p => p.name || 'zongora').join(', '); piano.out = [...acc.outputs.values()].find(p => p.state !== 'disconnected') || null;
  piano.state = ins.length ? 'on' : 'wait'; if (was === 'on' && !ins.length) for (const m of [...held]) key(m, false);
  tell();
}
export async function connect(fresh = false) {
  if (!navigator.requestMIDIAccess) { piano.state = 'none'; return tell(); }
  try {
    if (fresh || !acc || piano.state !== 'on') { const a = await navigator.requestMIDIAccess(); if (acc && acc !== a) { acc.onstatechange = null; for (const p of acc.inputs.values()) p.onmidimessage = null; } acc = a; }
    acc.onstatechange = ports; ports(); } catch { piano.state = 'denied'; tell(); }
}
export const canPair = () => !!window.midiweb?.bluetoothMIDIAvailable;
export const pair = () => window.midiweb.openBluetoothMIDI();
export const midiwebLink = () => 'midiweb://open-url?url=' + encodeURIComponent(location.origin + location.pathname) + '&fullscreen=1';

/* ---------- Hang ---------- */
let AC = null, OUT = null, live = [];
export let viaPiano = false; export const setViaPiano = v => { viaPiano = v; };
export function wake() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (!AC || AC.state === 'closed') { AC = new (window.AudioContext || window.webkitAudioContext)(); OUT = AC.createGain(); OUT.gain.value = .8; const c = AC.createDynamicsCompressor(); OUT.connect(c); c.connect(AC.destination); }
  if (AC.state !== 'running') AC.resume(); return AC;
}
if (globalThis.addEventListener) for (const e of ['pointerup', 'keydown']) addEventListener(e, wake, true);
export const now = () => wake().currentTime;
/** Az AudioContext egy időpontja a performance.now() órán, másodpercben, amikor a hang ténylegesen megszólal. */
export const toPerf = t => performance.now() / 1000 + (t - AC.currentTime) + (AC.outputLatency || AC.baseLatency || 0);
function partial(f, t, d, v, type = 'sine') { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(OUT); o.start(t); o.stop(t + d + .03); live.push(o); o.onended = () => { live = live.filter(x => x !== o); }; }
export function note(midi, t = now(), dur = .6, vel = .5, own = true) {
  if (own && viaPiano && piano.out) { const p = performance.now() + (t - AC.currentTime) * 1000; piano.out.send([0x90, midi, Math.round(vel * 110) + 10], p); piano.out.send([0x80, midi, 0], p + dur * 950); return; }
  wake(); const f = 440 * 2 ** ((midi - 69) / 12), d = Math.max(.35, dur * 1.25), v = vel * .5;
  partial(f, t, d, v, 'triangle'); partial(f * 2, t, d * .6, v * .35); partial(f * 3.01, t, d * .35, v * .16); partial(f * 4.02, t, .12, v * .1);
}
export const click = (t, strong) => { wake(); partial(strong ? 1500 : 1000, t, .06, strong ? .5 : .3, 'square'); };
export function hush() { for (const o of live) try { o.stop(); } catch {} live = []; try { piano.out?.clear?.(); if (viaPiano) piano.out?.send([0xb0, 123, 0]); } catch {} }
export const fx = { good: () => [72, 76, 79, 84].forEach((m, i) => note(m, now() + i * .09, .4, .35, false)), win: () => [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => note(m, now() + i * .11, .7, .4, false)), gift: () => [79, 83, 86, 91].forEach((m, i) => note(m, now() + i * .07, .5, .3, false)) };
