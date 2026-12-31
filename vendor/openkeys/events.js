// Az OpenKeys projektből (MIT, © 2026 Paul Joshi and OpenKeys contributors): src/core/score/events.ts, típusok nélkül. Lásd LICENSE.
const EPS = 1e-4;
export function buildScoreEvents(notes, hands = 'both') {
    const playable = notes.filter((n)=>!n.tiedFromPrevious).filter((n)=>hands === 'both' || n.hand === hands || n.hand === 'unknown' && hands === 'R').sort((a, b)=>a.startBeat - b.startBeat || handOrder(a.hand) - handOrder(b.hand) || a.midi - b.midi);
    const events = [];
    for (const n of playable){
        const last = events[events.length - 1];
        if (last && Math.abs(last.startBeat - n.startBeat) < EPS && last.hand === n.hand) {
            if (!last.notes.some((x)=>x.midi === n.midi)) last.notes.push(n);
            continue;
        }
        events.push({
            index: events.length,
            startBeat: n.startBeat,
            hand: n.hand,
            notes: [
                n
            ],
            measure: n.measure
        });
    }
    return events;
}
function handOrder(h) {
    return h === 'L' ? 0 : h === 'R' ? 1 : 2;
}
export function buildMoments(events) {
    const out = [];
    for (const e of events){
        const last = out[out.length - 1];
        if (last && Math.abs(last.startBeat - e.startBeat) < EPS) {
            for (const n of e.notes)if (!last.notes.some((x)=>x.midi === n.midi)) last.notes.push(n);
            if (last.hand !== e.hand) last.hand = 'unknown';
            continue;
        }
        out.push({
            ...e,
            index: out.length,
            notes: [
                ...e.notes
            ]
        });
    }
    return out;
}
export function notesForHands(score, hands) {
    if (hands === 'both') return score.notes;
    return score.notes.filter((n)=>n.hand === hands || n.hand === 'unknown' && hands === 'R');
}
export function otherHandNotes(score, hands) {
    if (hands === 'both') return [];
    return score.notes.filter((n)=>!(n.hand === hands || n.hand === 'unknown' && hands === 'R'));
}
export function notesSoundingAt(notes, beat) {
    return notes.filter((n)=>n.startBeat <= beat + EPS && n.startBeat + n.durationBeats > beat + EPS);
}
export function notesInMeasures(notes, from, to) {
    return notes.filter((n)=>n.measure >= from && n.measure <= to);
}
export function tiedLengthBeats(notes, note) {
    let end = note.startBeat + note.durationBeats;
    let found = true;
    while(found){
        found = false;
        for (const n of notes){
            if (n.tiedFromPrevious && n.midi === note.midi && Math.abs(n.startBeat - end) < EPS) {
                end = n.startBeat + n.durationBeats;
                found = true;
                break;
            }
        }
    }
    return end - note.startBeat;
}
