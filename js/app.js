import { defs, hog, hogSvg, WEAR, SLOTS, COLORS, item } from './hog.js';
import { onKey, onStatus, held, key, piano, connect, canPair, pair, midiwebLink, now, toPerf, note, click, hush, fx, setViaPiano, wake } from './io.js';
import { readScore } from './import.js';
import { transcribe } from './transcribe.js';
import { LEVELS, FIELDS, arrange, slice, stages } from './levels.js';
import { SONGS } from './songs.js';
import { Sheet } from './sheet.js';
import { WaitFollower } from '../vendor/openkeys/wait.js';

const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
$('defs').innerHTML = defs();
const NAMES = ['C', 'Cisz', 'D', 'Disz', 'E', 'F', 'Fisz', 'G', 'Gisz', 'A', 'B', 'H'], FLATS = ['C', 'Desz', 'D', 'Esz', 'E', 'F', 'Gesz', 'G', 'Asz', 'A', 'B', 'H'];
const nameOf = (m, f = 0) => (f < 0 ? FLATS : NAMES)[m % 12];

/* ---------- Mentés ---------- */
const KEY = 'sunboard-v1';
const newP = (id, name, h) => ({ id, name, lvl: 0, over: {}, tested: 0, w: { h }, col: 0, own: [h], done: {} });
let S = { players: [newP('p1', '1. játékos', 'masni'), newP('p2', '2. játékos', 'nyuszi')], cur: 'p1', songs: [], piano: 0 };
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o?.players?.length) S = { ...S, ...o }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { return false; } };
const me = () => S.players.find(p => p.id === S.cur) || S.players[0], setOf = p => ({ ...LEVELS[p.lvl], ...p.over });
const songs = () => [...S.songs, ...SONGS], songOf = id => songs().find(s => s.id === id);
setViaPiano(!!S.piano);

/* ---------- Nézetek ---------- */
let V = 'home';
function show(v) { hush(); stopAll(); V = v; document.querySelectorAll('.view').forEach(e => { e.hidden = e.id !== v; }); if (v === 'home') home(); lock(v === 'play' || v === 'rec'); }
let WL = null; async function lock(on) { try { if (on) WL ??= await navigator.wakeLock?.request('screen'); else { WL?.release(); WL = null; } } catch {} }
document.addEventListener('visibilitychange', () => { WL = null; if (document.hidden) { hush(); if (V === 'rec') recReady(); if (V === 'play' && P?.listening) endListen(); } else { lock(V === 'play' || V === 'rec'); if (['on', 'wait'].includes(piano.state)) connect(true); } });
document.querySelectorAll('.back').forEach(b => { b.onclick = () => V === 'edit' && (E.fresh || E.undo.length) ? ask('Még nem mentetted el. Kilépsz mentés nélkül?', 'Igen, kilépek', () => show('home')) : show('home'); });
const openD = id => { const d = $(id); if (!d.open) d.showModal(); d.scrollTop = 0; };
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
for (const d of ['dSet', 'dLvl']) $(d).addEventListener('close', () => { if (V === 'home') home(); });
const ask = (q, yes, f) => { $('ahead').textContent = q; $('ayes').textContent = yes; $('ayes').onclick = () => { $('dAsk').close(); f(); }; openD('dAsk'); };
const timers = new Set(), later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); return t; };
function stopAll() { timers.forEach(clearTimeout); timers.clear(); if (P) P.listening = false; R = null; }

function home() {
  const p = me(), n = p.lvl + 1, own = Object.keys(p.over).length;
  $('tabs').innerHTML = S.players.map(q => `<button data-p="${q.id}" aria-pressed="${q === p}">${esc(q.name)}</button>`).join('');
  $('hog').innerHTML = hogSvg(p, 'joy'); $('lvl').textContent = `${n}. szint: ${LEVELS[p.lvl].name}${own ? ' (saját beállítással)' : ''}`;
  $('songs').innerHTML = songs().map(s => { const st = p.done[s.id] || 0, mine = S.songs.includes(s); return `<div class="song"><button data-s="${s.id}"><b>${esc(s.title)}</b><small>${st ? `<span class="stars" aria-label="${st} csillag">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span>` : esc(mine ? 'saját dallam' : s.from)}</small></button>${mine ? `<button class="pen" data-e="${s.id}">Kotta</button>` : ''}</div>`; }).join('');
}
$('tabs').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { S.cur = b.dataset.p; save(); home(); } };
$('songs').onclick = e => { const s = e.target.closest('[data-s]'), k = e.target.closest('[data-e]'); if (k) edit(songOf(k.dataset.e)); else if (s) start(songOf(s.dataset.s)); };
$('new').onclick = () => { reach(); show('rec'); recReady(); };
$('hog').onclick = () => { show('dress'); dress(); };

/* ---------- Zongora állapota ---------- */
onStatus(p => {
  const c = $('pst'), t = { on: 'Zongora: kapcsolódva', wait: 'Zongora keresése', none: 'Zongora nélkül', denied: 'Zongora: nincs engedély', off: 'Zongora csatlakoztatása' }[p.state]; c.textContent = t; c.classList.toggle('on', p.state === 'on');
  const x = $('ptxt'), b = $('pbtn'); b.replaceChildren();
  const add = (label, f, href) => { const e = document.createElement(href ? 'a' : 'button'); e.className = 'btn'; e.textContent = label; if (href) e.href = href; else e.onclick = f; b.append(e); };
  if (p.state === 'on') x.textContent = `Hallom a zongorát (${p.name}). Üss le egy billentyűt!`;
  else if (p.state === 'none') { x.textContent = 'Ez a böngésző nem tud zongorát olvasni. iPaden és iPhone-on a MIDIWeb alkalmazásban nyisd meg a játékot. Addig a képernyőn is lehet játszani.'; add('Megnyitás a MIDIWebben', null, midiwebLink()); }
  else if (p.state === 'denied') { x.textContent = 'A böngésző nem engedte a zongorát. Töltsd újra az oldalt, és válaszd az engedélyezést.'; add('Újratöltés', () => location.reload()); }
  else { x.textContent = 'Kapcsold be a zongorát, aztán párosítsd.'; if (p.state === 'off') add('Csatlakozás', () => connect()); if (canPair()) add('Zongora párosítása', pair); }
  document.querySelectorAll('.pconn').forEach(e => { e.hidden = p.state === 'on' || p.state === 'none'; e.textContent = 'Zongora csatlakoztatása'; });
  if (V === 'play' && P?.part) keys();
});
const reach = () => { if (piano.state !== 'on') connect(); };
for (const b of [$('pst'), ...document.querySelectorAll('.pconn')]) b.onclick = () => { reach(); openD('dPiano'); };
onKey(e => { if (e.on && $('dPiano').open && piano.state === 'on') $('ptxt').textContent = `Ezt hallottam: ${nameOf(e.midi)}. Minden rendben!`; });

/* ---------- Képernyő-billentyűk ---------- */
const black = m => [1, 3, 6, 8, 10].includes(m % 12);
function drawKb(el, lo, hi, want = [], names = false) {
  while (black(lo)) lo--; while (black(hi)) hi++;
  const W = []; for (let m = lo; m <= hi; m++) if (!black(m)) W.push(m); const w = 100 / W.length;
  el.innerHTML = W.map((m, i) => `<i data-m="${m}" class="${want.includes(m) ? 'want' : ''}" style="left:${i * w}%;width:${w}%">${names || want.includes(m) ? NAMES[m % 12] : ''}</i>` + (i < W.length - 1 && black(m + 1) ? `<i data-m="${m + 1}" class="b ${want.includes(m + 1) ? 'want' : ''}" style="left:${(i + .68) * w}%;width:${w * .64}%"></i>` : '')).join('');
}
for (const el of [$('rkb'), $('pkb')]) {
  const on = new Map(), at = e => { const k = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.kb i'); return k ? +k.dataset.m : null; };
  el.addEventListener('pointerdown', e => { e.preventDefault(); const m = at(e); if (m === null) return; el.setPointerCapture?.(e.pointerId); on.set(e.pointerId, m); note(m, now(), .6, .5, false); key(m, true, 80, e.timeStamp || performance.now(), true); });
  const up = e => { const m = on.get(e.pointerId); if (m !== undefined) { on.delete(e.pointerId); key(m, false, 0, e.timeStamp || performance.now(), true); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
onKey(e => document.querySelectorAll(`.kb [data-m="${e.midi}"]`).forEach(k => k.classList.toggle('on', e.on)));

/* ---------- Új dallam ---------- */
let R = null; const RO = { bpm: 80, beats: 4 };
function recReady() {
  timers.forEach(clearTimeout); timers.clear(); hush(); R = null; $('rhog').innerHTML = hogSvg(me(), 'ok'); $('ropt').hidden = false; $('rgo').textContent = 'Kezdjük!'; $('rgo').hidden = false;
  $('rmsg').textContent = `Koppints a Kezdjük gombra! A süni egy ütemet számol, aztán játszhatod a dallamot a kopogásra.`;
  $('rbpm').innerHTML = [[60, 'Lassú'], [80, 'Közepes'], [104, 'Gyors']].map(([v, t]) => `<button data-v="${v}" aria-pressed="${RO.bpm === v}">${t}</button>`).join('');
  $('rbar').innerHTML = [2, 3, 4].map(v => `<button data-v="${v}" aria-pressed="${RO.beats === v}">${v}/4</button>`).join('');
  $('beats').innerHTML = '<i></i>'.repeat(RO.beats); const small = innerWidth < 640; drawKb($('rkb'), small ? 60 : 53, small ? 76 : 84, [], true);
}
for (const [id, k] of [['rbpm', 'bpm'], ['rbar', 'beats']]) $(id).onclick = e => { const b = e.target.closest('[data-v]'); if (b) { RO[k] = +b.dataset.v; recReady(); } };
$('rload').onclick = () => $('rfile').click();
$('rfile').onchange = async () => {
  const f = $('rfile').files[0]; $('rfile').value = ''; if (!f) return; $('rmsg').textContent = 'Olvasom a kottát…';
  try { if (f.size > 8e6) throw Object.assign(new Error(), { say: 'Ez a fájl túl nagy.' }); const s = await readScore(f.name, new Uint8Array(await f.arrayBuffer())); if (V === 'rec') edit({ id: 'u' + Date.now().toString(36), ...s }, true); }
  catch (e) { if (V === 'rec') $('rmsg').textContent = e.say || 'Ezt a kottát nem sikerült beolvasni.'; }
};
$('rgo').onclick = () => R ? recStop() : recStart();
function recStart() {
  wake(); const spb = 60 / RO.bpm, t0 = now() + .35 + RO.beats * spb, lag = toPerf(t0) - performance.now() / 1000 - (t0 - now()), r = R = { zero: toPerf(t0), notes: [], open: new Map(), last: null };
  $('ropt').hidden = true; $('rgo').textContent = 'Kész vagyok'; $('rmsg').textContent = 'Figyelj…';
  let i = -RO.beats; const lamps = [...$('beats').children];
  const ms = () => performance.now() / 1000, step = () => {
    if (R !== r) return; const t = r.zero + i * spb, n = ((i % RO.beats) + RO.beats) % RO.beats, k = i; click(now() + Math.max(0, t - lag - ms()), n === 0);
    later(() => { if (R !== r) return; lamps.forEach((l, j) => l.classList.toggle('on', j === n)); if (k < 0) $('rmsg').textContent = `${k + RO.beats + 1}`; else if (k === 0) $('rmsg').textContent = 'Most te játszol!'; }, Math.max(0, (t - ms()) * 1000));
    i++;
    const quiet = r.last !== null && !r.open.size && performance.now() / 1000 - r.last > spb * RO.beats * 2;
    if (quiet || i > 90 * RO.bpm / 60) return recStop();   // két ütem csend vagy másfél perc után magától vége
    later(step, Math.max(0, (t + spb - ms()) * 1000 - 120));
  };
  step();
}
onKey(e => {
  if (V !== 'rec' || !R) return; const t = e.t - R.zero;
  if (e.on) { if (t < -60 / RO.bpm * .9) return; const n = { midi: e.midi, start: t, dur: null, vel: e.vel }; R.notes.push(n); R.open.set(e.midi, n); }
  else { const n = R.open.get(e.midi); if (n) { n.dur = Math.max(.03, t - n.start); R.open.delete(e.midi); } }
  R.last = e.t;
});
function recStop() {
  const r = R; if (!r) return; const end = performance.now() / 1000 - r.zero; for (const n of r.notes) n.dur ??= Math.max(.1, end - n.start);
  const s = transcribe(r.notes, RO); recReady();
  if (!s) { $('rmsg').textContent = piano.state === 'on' ? 'Nem hallottam semmit. Próbáljuk újra!' : 'Nem hallottam semmit. Csatlakoztasd a zongorát, vagy játssz a képernyőn!'; return; }
  const d = new Date(), base = `Dallam ${d.getMonth() + 1}. ${d.getDate()}.`; let title = base, i = 2; while (S.songs.some(x => x.title === title)) title = `${base} (${i++})`;
  edit({ id: 'u' + Date.now().toString(36), title, ...s }, true);
}

/* ---------- Kotta javítása ---------- */
let E = null; const esh = new Sheet($('esheet'));
function edit(song, fresh = false) { show('edit'); E = { s: structuredClone(song), fresh, sel: null, undo: [], raw: true }; $('ename').value = song.title; $('edel').textContent = fresh ? song.file ? 'Eldobom' : 'Eldobom, újra játszom' : 'Törlöm a dalt'; paintE(); }
const rawSet = s => ({ left: s.notes.some(n => n.h === 'L') && s.notes.some(n => n.h !== 'L') ? 'full' : 'none', span: 88, fifths: 6, grid: .25, dots: 1 });
const rawScore = s => { const f = rawSet(s); return arrange(s, f.left === 'none' ? { ...f, left: 'full', alone: 1 } : f); };
async function paintE() {
  const e = E, sc = e.raw ? rawScore(e.s) : arrange(e.s, setOf(me()));
  if (e.raw && !e.s.notes.some(n => n.h === 'L')) sc.notes = sc.notes.filter(n => n.hand === 'R');
  $('emode').innerHTML = `<button data-r="1" aria-pressed="${e.raw}">${e.s.file ? 'Eredeti kotta' : 'Ahogy eljátszottad'}</button><button data-r="" aria-pressed="${!e.raw}">${esc(me().name)} szintjén</button>`;
  tools(); $('emsg').textContent = !e.raw ? 'Így fogja látni a kottát a játékban.' : e.sel ? `Kiválasztva: ${nameOf(e.sel.m, e.s.fifths)}` : e.s.mixed ? 'Ebben a dalban ütemváltás van, ezért az ütemvonalak elcsúszhatnak.' : 'Ha valami nem stimmel, koppints a hangra, és javítsd ki.';
  await esh.show(sc, innerWidth < 640 ? .85 : 1.15); if (E !== e) return;
  if (e.sel) { const n = sc.notes.find(n => n.midi === e.sel.m && Math.abs(n.startBeat - e.sel.b) < .01); if (n) { esh.mark(n.id, 'sel'); esh.see(n.id); } }
}
const TOOLS = [['up', 'Feljebb'], ['down', 'Lejjebb'], ['back', 'Előbb'], ['fwd', 'Később'], ['short', 'Rövidebb'], ['long', 'Hosszabb'], ['del', 'Törlés'], ['undo', 'Visszavonás']];
const tools = () => { $('etools').hidden = !E.raw; $('etools').innerHTML = TOOLS.map(([k, t]) => `<button class="btn soft" data-t="${k}" ${k === 'undo' ? E.undo.length ? '' : 'disabled' : E.sel ? '' : 'disabled'}>${t}</button>`).join(''); };
$('emode').onclick = e => { const b = e.target.closest('[data-r]'); if (b) { E.raw = !!b.dataset.r; E.sel = null; paintE(); } };
$('esheet').onclick = e => { if (!E?.raw) return; const id = esh.at(e.clientX, e.clientY), n = id && esh.score.notes.find(x => x.id === id); E.sel = n ? E.s.notes.find(x => x.m === n.midi && Math.abs(x.b - n.startBeat) < .01) || null : null; if (E.sel) note(E.sel.m); paintE(); };
$('etools').onclick = ev => {
  const k = ev.target.closest('[data-t]')?.dataset.t, e = E; if (!k) return;
  if (k === 'undo') { e.s.notes = e.undo.pop(); e.sel = null; return paintE(); }
  const n = e.sel; if (!n) return; e.undo.push(structuredClone(e.s.notes));
  const same = e.s.notes.filter(x => x.h === n.h && x !== n), prev = Math.max(-1, ...same.filter(x => x.b < n.b - .01).map(x => x.b)), next = Math.min(Infinity, ...same.filter(x => x.b > n.b + .01).map(x => x.b));
  const st = .5, P0 = same.filter(x => x.b === prev);
  if (k === 'up') n.m = Math.min(108, n.m + 1); if (k === 'down') n.m = Math.max(21, n.m - 1);
  if (k === 'up' || k === 'down') note(n.m);
  if (k === 'short') n.d = Math.max(.25, n.d > st ? n.d - st : n.d / 2); if (k === 'long') n.d = Math.min(next - n.b, n.d + st, 8);
  if (k === 'back' || k === 'fwd') { const b = k === 'back' ? n.b - st : n.b + st; if (b > prev + .01 && b >= 0 && b < next - .01) { const end = Math.max(b + .25, n.b + n.d); for (const x of P0) if (x.b + x.d >= n.b - .01) x.d = b - x.b; n.b = b; n.d = Math.min(end, next) - b; } }
  if (k === 'del') { e.s.notes = e.s.notes.filter(x => x !== n); e.sel = null; if (!e.s.notes.length) { e.s.notes = e.undo.pop(); $('emsg').textContent = 'Egy hang legalább kell.'; return tools(); } for (const x of P0) if (x.b + x.d >= n.b - .01 && !same.some(y => y.b === n.b)) x.d = n.b + n.d - x.b; }
  paintE();
};
$('elisten').onclick = () => { hush(); playScore(E.raw ? rawScore(E.s) : arrange(E.s, setOf(me())), esh); };
$('esave').onclick = () => { E.s.title = $('ename').value.trim() || 'Névtelen dallam'; const i = S.songs.findIndex(x => x.id === E.s.id); if (i < 0) S.songs.unshift(E.s); else S.songs[i] = E.s; if (!save()) { $('emsg').textContent = 'Nem fér több dal az eszközre. Törölj egy régit!'; if (i < 0) S.songs.shift(); return; } show('home'); };
$('edel').onclick = () => { const id = E.s.id; if (E.fresh) { show('rec'); recReady(); } else ask('Biztosan törlöd ezt a dalt?', 'Igen, törlöm', () => { S.songs = S.songs.filter(x => x.id !== id); S.players.forEach(p => { delete p.done[id]; }); save(); show('home'); }); };

/** Lejátszás; közben a kottán jelöli, hol tart. Vissza: hossz másodpercben. */
function playScore(sc, sh, each) {
  const spb = 60 / sc.tempoMap[0].bpm, t0 = now() + .12;
  for (const n of sc.notes) { note(n.midi, t0 + n.startBeat * spb, n.durationBeats * spb * .95, n.hand === 'L' ? .35 : .5); }
  for (const b of new Set(sc.notes.map(n => n.startBeat))) { const N = sc.notes.filter(n => n.startBeat === b); later(() => { N.forEach(n => sh.mark(n.id, 'now')); sh.see(N[0].id); each?.(b); }, (b * spb + .12) * 1000); later(() => N.forEach(n => sh.mark(n.id)), ((b + Math.min(...N.map(n => n.durationBeats))) * spb + .1) * 1000); }
  return Math.max(...sc.notes.map(n => n.startBeat + n.durationBeats)) * spb + .15;
}

/* ---------- Dalösvény ---------- */
let P = null; const psh = new Sheet($('psheet'));
function start(song, test = null) {
  reach(); show('play'); const p = me(), sc = test ? test.sc : arrange(song, setOf(p));
  P = { song, sc, test, st: test ? [[0, sc.measures.length]] : stages(sc), i: 0, tries: 0, wrong: 0, listening: false };
  $('ptitle').textContent = test ? `Próbajáték, ${test.n + 1}. kotta` : song.title; stage();
}
const zoomOf = s => innerHeight < 480 ? s.notes.some(n => n.hand === 'L') ? .72 : .95 : innerWidth < 640 ? .9 : 1.6;
async function stage() {
  const g = P, [a, b] = g.st[g.i]; g.part = slice(g.sc, a, b); g.F = null; g.bad = 0; g.hint = 0; g.miss = 0; $('pnext').hidden = true; $('plisten').hidden = !!g.test; $('phelp').textContent = g.test ? 'Ezt még nem tudom' : 'Segítség';
  $('pst2').innerHTML = g.st.map((_, i) => `<i class="${i < g.i ? 'ok' : i === g.i ? 'on' : ''}"></i>`).join('');
  $('pmsg').textContent = ''; path(); keys();
  await psh.show(g.part, zoomOf(g.part)); if (P !== g || V !== 'play') return;
  const whole = g.i === g.st.length - 1 && g.st.length > 1;
  if (g.test) go('Játszd le a kottából! Ha nehéz, az sem baj.'); else if (whole) go('Most jön az egész dal, elejétől a végéig!'); else listen();
}
function listen() {
  const g = P; hush(); timers.forEach(clearTimeout); timers.clear(); g.listening = true; g.F = null; psh.clear(); keys(); $('pmsg').textContent = 'Figyelj, így szól!'; $('plisten').textContent = 'Elég, én jövök';
  later(endListen, playScore(g.part, psh) * 1000 + 150);
}
function endListen() { if (!P?.listening) return; hush(); timers.forEach(clearTimeout); timers.clear(); P.listening = false; psh.clear(); go('Te jössz! Játszd vissza!'); }
function go(msg) {
  const g = P; g.F = new WaitFollower(g.part.notes, { chordWindow: .45, isHeld: m => held.has(m), minConfidence: 0, loop: false }); g.miss = 0; g.hint = 0; $('plisten').textContent = 'Hallgasd'; $('pmsg').textContent = msg; path(); next(); keys();
}
const want = () => P?.F?.current ? P.F.upcoming()[0].notes : [];
if (location.hostname === 'localhost') window.__want = () => (P?.listening ? [] : want()).map(n => n.midi);   // csak a gépi próbához
function next() { const N = want(); N.forEach(n => psh.mark(n.id, 'now')); if (N[0]) psh.see(N[0].id); }
function keys() {
  const g = P, N = g.part.notes.map(n => n.midi), on = piano.state === 'on', k = $('pkb'), tip = g.hint > 1 ? want().map(n => n.midi) : [];
  k.hidden = on && !tip.length; if (k.hidden) return; let lo = Math.min(...N), hi = Math.max(...N); while (lo % 12) lo--; while (hi % 12 !== 11) hi++; if (hi - lo < 16) hi += 12; drawKb(k, lo, hi, tip, g.hint > 0);
}
function hint(n) { const g = P; if (!g.F || g.F.done) return; g.hint = Math.max(g.hint, n); const s = want().map(x => nameOf(x.midi, g.part.keySignatures[0].fifths)).join(' és '); $('pmsg').textContent = n > 1 ? `${s}: itt van a billentyűzeten.` : `Ez a hang: ${s}`; keys(); }
onKey(e => {
  const g = P; if (V !== 'play' || !g || !e.on) return;
  // aki a süni játéka közben belekezd, az jön
  if (g.listening) { if (!g.part.notes.some(n => n.startBeat === g.part.notes[0].startBeat && n.midi === e.midi)) { $('pmsg').textContent = 'Most a süni játszik. Ha te jönnél, kezdd el a legelső hanggal!'; return; } endListen(); }
  if (!g.F || g.F.done) return;
  const before = want();
  for (const f of g.F.onNote({ kind: 'noteOn', midi: e.midi, time: e.t, confidence: 1 })) {
    if (f.type === 'hit') { psh.mark(f.noteId, 'hit'); if (g.hint > 1) keys(); }
    if (f.type === 'wrong') { g.miss++; if (g.miss === 1) g.bad++; face('ouch'); $('path').classList.remove('oops'); void $('path').offsetWidth; $('path').classList.add('oops'); if (!g.test) { if (g.miss >= 4) hint(2); else if (g.miss >= 2) hint(1); else if (before.some(n => n.midi % 12 === e.midi % 12)) $('pmsg').textContent = `Jó hang, csak egy oktávval ${e.midi > before.at(-1).midi ? 'lejjebb' : 'feljebb'} keresd!`; else $('pmsg').textContent = e.midi > before.at(-1).midi ? 'Egy kicsit lejjebb keresd!' : 'Egy kicsit feljebb keresd!'; } later(() => face('ok'), 500); }
    if (f.type === 'advance') { g.miss = 0; if (g.hint) { g.hint = 0; keys(); $('pmsg').textContent = 'Ez az!'; } move(f.eventIndex); if (!g.F.done) next(); }
    if (f.type === 'done') stageDone();
  }
});
$('plisten').onclick = () => P.listening ? endListen() : listen();
$('phelp').onclick = () => { if (P.test) return testEnd(false); if (P.listening) endListen(); hint(P.hint + 1); };
function stageDone() {
  const g = P, n = g.F.moments.length; g.tries += n; g.wrong += g.bad; face('joy');
  if (g.test) return later(() => testEnd(g.bad / n <= .25), 700);
  if (g.i === g.st.length - 1) return later(win, 900);
  fx.good(); const hard = g.bad / n > .34; $('pmsg').textContent = hard ? 'Megvan! Még egyszer, hogy könnyebben menjen?' : 'Ügyes! Jön a következő rész.';
  $('pnext').hidden = false; $('pnext').textContent = 'Tovább'; $('pnext').onclick = () => { timers.forEach(clearTimeout); timers.clear(); if (P !== g) return; g.i++; stage(); };
  if (!hard) later(() => $('pnext').onclick(), 1700);
}
// az ösvény: minden lépés egy kő
function path() {
  const n = (P.F?.moments.length ?? new Set(P.part.notes.map(x => x.startBeat)).size), w = $('path').clientWidth || 600, h = $('path').clientHeight || 90, k = Math.min(h * .92, 96), x = i => 30 + i * (w - 60 - k * .3) / n, y = i => h * .72 + Math.sin(i / n * Math.PI * 3) * h * .1;
  P.xy = i => [x(i) - k / 2, y(i) - k * .86]; const r = Math.max(3, Math.min(9, (w - 60) / n / 3.2));
  $('path').innerHTML = `<svg aria-hidden="true"><path d="M${Array.from({ length: 41 }, (_, i) => `${x(i * n / 40).toFixed(1)} ${y(i * n / 40).toFixed(1)}`).join('L')}" fill="none" stroke="#c9a46a" stroke-width="${r * 2.6}" stroke-linecap="round"/>${Array.from({ length: n }, (_, i) => `<circle cx="${x(i + 1)}" cy="${y(i + 1)}" r="${r}" fill="#f3e3bd"/>`).join('')}<g transform="translate(${x(n) - 6} ${y(n) - 44})"><path d="M0 22L20 4l20 18v22H0Z" fill="#8b4f2b"/><path d="M-5 24L20 1l25 23" fill="none" stroke="#d4583b" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 44V32a6 6 0 0 1 12 0v12Z" fill="#ffe08a"/></g><g class="me"><svg width="${k}" height="${k}" viewBox="-10 -14 120 114"><g id="pf"></g></svg></g></svg>`;
  face('ok'); move(0);
}
function face(f) { const e = $('pf'); if (e) e.innerHTML = hog(me(), f); }
function move(i) { const [x, y] = P.xy(i), m = $('path').querySelector('.me'); if (m) m.style.transform = `translate(${x}px,${y}px)`; }
addEventListener('resize', () => { if (V === 'play' && P?.part) { const i = P.F?.index || 0; path(); move(i); keys(); clearTimeout(rz); rz = setTimeout(async () => { if (V !== 'play') return; const g = P; await psh.show(g.part, zoomOf(g.part)); if (P === g && g.F) next(); }, 250); } else if (V === 'rec' && !R) recReady(); }); let rz = 0;

function win() {
  const g = P, p = me(), ok = 1 - g.wrong / g.tries, st = ok >= .95 ? 3 : ok >= .8 ? 2 : 1, had = p.done[g.song.id] || 0, better = st > had; if (better) p.done[g.song.id] = st;
  let gift = null; const left = WEAR.filter(w => !p.own.includes(w[0])); if (better && left.length) { gift = left[Math.floor(Math.random() * left.length)]; p.own.push(gift[0]); }
  save(); (gift ? fx.gift : fx.win)(); if (gift) later(fx.win, 500);
  $('whog').innerHTML = hogSvg(gift ? { ...p, w: { ...p.w, [gift[1]]: gift[0] } } : p, 'joy'); $('whead').textContent = `Hazaért a süni! ${'★'.repeat(st)}${'☆'.repeat(3 - st)}`;
  $('wtxt').textContent = gift ? `Új ruhát kaptál: ${gift[2].replace(/\u00ad/g, '')}!` : 'Szépen végigjátszottad az egész dalt.';
  const B = $('wbtn'); B.replaceChildren(); const add = (t, f, soft) => { const b = document.createElement('button'); b.className = 'btn' + (soft ? ' soft' : ''); b.textContent = t; b.onclick = () => { $('dWin').close(); f(); }; B.append(b); };
  if (gift) add('Felveszem!', () => { p.w = { ...p.w, [gift[1]]: gift[0] }; save(); show('home'); });
  if (st === 3 && p.lvl < LEVELS.length - 1) add(`Kipróbálom nehezebben (${LEVELS[p.lvl + 1].name})`, () => { p.lvl++; p.over = {}; save(); start(g.song); }, !!gift);
  if (st === 1 && p.lvl > 0) add(`Kipróbálom könnyebben (${LEVELS[p.lvl - 1].name})`, () => { p.lvl--; p.over = {}; save(); start(g.song); }, true);
  add('Még egyszer', () => start(g.song), true); add('Daloskönyv', () => show('home'), true); openD('dWin');
}
$('dWin').addEventListener('cancel', e => { e.preventDefault(); $('dWin').close(); show('home'); });

/* ---------- Szintek ---------- */
function lvlPaint() {
  const p = me(), s = setOf(p); $('lhead').textContent = `${p.name} szintje`;
  $('lbody').innerHTML = `<div class="seg" role="group" aria-label="Szint">${LEVELS.map((l, i) => `<button data-l="${i}" aria-pressed="${p.lvl === i && !Object.keys(p.over).length}">${i + 1}. ${l.name}</button>`).join('')}</div>` + FIELDS.map(([k, t, o]) => `<h3>${t}</h3><div class="seg" role="group" aria-label="${t}">${o.map(([v, n]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${s[k] === v}">${n}</button>`).join('')}</div>`).join('');
}
$('lvlb').onclick = () => { lvlPaint(); openD('dLvl'); };
$('lbody').onclick = e => { const b = e.target.closest('button'); if (!b) return; const p = me(); if (b.dataset.l) { p.lvl = +b.dataset.l; p.over = {}; } else { const k = b.dataset.k, v = FIELDS.find(f => f[0] === k)[2].find(o => String(o[0]) === b.dataset.v)[0]; if (LEVELS[p.lvl][k] === v) delete p.over[k]; else p.over[k] = v; } save(); lvlPaint(); };
const TEST = [['orom', 0, 2], ['csillag', 0, 2], ['janos', 4, 6], ['menuett', 0, 2], ['csillag', 0, 2], ['menuett', 0, 2]];
const testAt = n => { const [id, a, b] = TEST[n], s = songOf(id); start(s, { n, sc: slice(arrange(s, LEVELS[n]), a, b) }); };
$('ltest').onclick = () => { $('dLvl').close(); testAt(0); };
function testEnd(ok) {
  const n = P.test.n, p = me(); if (ok && n + 1 < TEST.length) { fx.good(); return testAt(n + 1); }
  p.lvl = ok ? n : Math.max(0, n - 1); p.over = {}; p.tested = 1; save(); fx.win();
  $('whog').innerHTML = hogSvg(p, 'joy'); $('whead').textContent = `A te szinted: ${LEVELS[p.lvl].name}`; $('wtxt').textContent = 'Ehhez igazítom a kottákat. Bármikor átállítható.'; $('wbtn').innerHTML = '<button class="btn">Mehet!</button>'; $('wbtn').firstChild.onclick = () => { $('dWin').close(); show('home'); }; openD('dWin');
}

/* ---------- Ruhatár ---------- */
let tab = 'h';
function dress() {
  const p = me(); $('dbig').innerHTML = hogSvg(p, 'joy'); $('dtabs').innerHTML = SLOTS.map(([k, n]) => `<button data-t="${k}" aria-pressed="${tab === k}">${n}</button>`).join('');
  $('dwear').innerHTML = tab === 'c' ? COLORS.map((c, i) => `<button data-c="${i}" aria-pressed="${p.col === i}">${hogSvg({ col: i, w: {} })}${c[2]}</button>`).join('') : `<button data-h="" aria-pressed="${!p.w[tab]}">${hogSvg({ col: p.col, w: {} })}Semmi</button>` + WEAR.filter(o => o[1] === tab).map(o => { const h = p.own.includes(o[0]); return `<button data-h="${o[0]}" class="${h ? '' : 'no'}" ${h ? '' : 'aria-disabled="true"'} aria-pressed="${p.w[tab] === o[0]}">${hogSvg({ col: p.col, w: { [tab]: o[0] } })}${o[2]}</button>`; }).join('');
}
$('dtabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; dress(); } };
$('dwear').onclick = e => { const b = e.target.closest('button'), p = me(); if (!b || b.classList.contains('no')) return; if (b.dataset.c) p.col = +b.dataset.c; else if (b.dataset.h && p.w[tab] !== b.dataset.h) p.w[item(b.dataset.h)[1]] = b.dataset.h; else delete p.w[tab]; save(); dress(); };

/* ---------- Beállítások ---------- */
$('gear').onclick = () => {
  $('sbody').innerHTML = S.players.map((p, i) => `<h3>${i + 1}. játékos neve</h3><input data-n="${p.id}" maxlength="14" value="${esc(p.name)}" aria-label="${i + 1}. játékos neve">`).join('') + `<h3>Honnan szóljon a süni játéka?</h3><div class="seg"><button data-o="0" aria-pressed="${!S.piano}">Az iPadből</button><button data-o="1" aria-pressed="${!!S.piano}">A zongorából</button></div><p style="margin-top:12px"><a href="proba/">Zongora kapcsolatpróbája</a></p><p style="margin-top:8px;font-size:15px">A kottázás és az értékelés részben az OpenKeys (MIT), a kottarajz az OpenSheetMusicDisplay (BSD-3) munkája. <a href="NOTICE.md">Licencek</a></p>`;
  openD('dSet');
};
$('sbody').oninput = e => { const p = S.players.find(q => q.id === e.target.dataset.n); if (p) { p.name = e.target.value.trim() || p.name; save(); } };
$('sbody').onclick = e => { const b = e.target.closest('[data-o]'); if (!b) return; S.piano = +b.dataset.o; setViaPiano(!!S.piano); save(); b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };

// a MIDIWebben és ahol az engedély nem kérdezhető le, rögtön kapcsolódunk; máshol az első játékig várunk az engedélykéréssel
home(); if (!navigator.requestMIDIAccess || window.midiweb || !navigator.permissions?.query) connect(); else navigator.permissions.query({ name: 'midi' }).then(s => { if (s.state === 'granted') connect(); }, () => connect());
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
