// Az OpenKeys projektből (MIT, © 2026 Paul Joshi and OpenKeys contributors): src/core/score/hands.ts, típusok nélkül. Lásd LICENSE.
import { mean } from './music.js';
export function assignHandsBySplit(notes, splitPoint = 60) {
    const sorted = [
        ...notes
    ].sort((a, b)=>a.startBeat - b.startBeat || a.midi - b.midi);
    let lastR = splitPoint + 7;
    let lastL = splitPoint - 12;
    let i = 0;
    while(i < sorted.length){
        let j = i;
        while(j < sorted.length && Math.abs(sorted[j].startBeat - sorted[i].startBeat) < 1e-4)j++;
        const group = sorted.slice(i, j);
        if (group.length > 1 && group[group.length - 1].midi - group[0].midi > 14) {
            let gapAt = 1;
            let gap = -1;
            for(let k = 1; k < group.length; k++){
                const g = group[k].midi - group[k - 1].midi;
                const score = g * 10 - Math.abs((group[k].midi + group[k - 1].midi) / 2 - splitPoint) * 0.01;
                if (score > gap) {
                    gap = score;
                    gapAt = k;
                }
            }
            for(let k = 0; k < group.length; k++)group[k].hand = k < gapAt ? 'L' : 'R';
        } else {
            for (const n of group){
                let hand = n.midi >= splitPoint ? 'R' : 'L';
                if (Math.abs(n.midi - splitPoint) <= 4) {
                    hand = Math.abs(n.midi - lastR) <= Math.abs(n.midi - lastL) ? 'R' : 'L';
                }
                n.hand = hand;
            }
        }
        const rs = group.filter((n)=>n.hand === 'R').map((n)=>n.midi);
        const ls = group.filter((n)=>n.hand === 'L').map((n)=>n.midi);
        if (rs.length) lastR = 0.6 * lastR + 0.4 * mean(rs);
        if (ls.length) lastL = 0.6 * lastL + 0.4 * mean(ls);
        i = j;
    }
    return notes;
}
export function handsForTracks(trackAverages) {
    if (trackAverages.length === 0) return [];
    if (trackAverages.length === 1) return [
        'unknown'
    ];
    const order = trackAverages.map((avg, i)=>({
            avg,
            i
        })).sort((a, b)=>b.avg - a.avg);
    const out = trackAverages.map(()=>'unknown');
    out[order[0].i] = 'R';
    out[order[order.length - 1].i] = 'L';
    for(let k = 1; k < order.length - 1; k++){
        const t = order[k];
        out[t.i] = Math.abs(t.avg - order[0].avg) < Math.abs(t.avg - order[order.length - 1].avg) ? 'R' : 'L';
    }
    return out;
}
