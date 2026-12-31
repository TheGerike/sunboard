// Az OpenKeys projektből (MIT, © 2026 Paul Joshi and OpenKeys contributors): src/core/score/tempo.ts, típusok nélkül. Lásd LICENSE.
export class TempoMap {
    factor;
    points;
    constructor(tempoMap, factor = 1){
        this.factor = factor;
        const sorted = [
            ...tempoMap
        ].filter((p)=>p.bpm > 0).sort((a, b)=>a.beat - b.beat);
        if (sorted.length === 0 || sorted[0].beat > 0) sorted.unshift({
            beat: 0,
            bpm: sorted[0]?.bpm ?? 120
        });
        const pts = [];
        let sec = 0;
        for(let i = 0; i < sorted.length; i++){
            const p = sorted[i];
            if (i > 0) {
                const prev = pts[pts.length - 1];
                sec += (p.beat - prev.beat) * 60 / (prev.bpm * factor);
                if (p.beat === prev.beat) {
                    pts[pts.length - 1] = {
                        beat: p.beat,
                        bpm: p.bpm,
                        sec: prev.sec
                    };
                    continue;
                }
            }
            pts.push({
                beat: p.beat,
                bpm: p.bpm,
                sec
            });
        }
        this.points = pts;
    }
    withFactor(factor) {
        return new TempoMap(this.points.map((p)=>({
                beat: p.beat,
                bpm: p.bpm
            })), factor);
    }
    segmentForBeat(beat) {
        const pts = this.points;
        let lo = 0;
        let hi = pts.length - 1;
        while(lo < hi){
            const mid = lo + hi + 1 >> 1;
            if (pts[mid].beat <= beat) lo = mid;
            else hi = mid - 1;
        }
        return pts[lo];
    }
    segmentForSec(sec) {
        const pts = this.points;
        let lo = 0;
        let hi = pts.length - 1;
        while(lo < hi){
            const mid = lo + hi + 1 >> 1;
            if (pts[mid].sec <= sec) lo = mid;
            else hi = mid - 1;
        }
        return pts[lo];
    }
    beatToSec(beat) {
        const p = this.segmentForBeat(beat);
        return p.sec + (beat - p.beat) * 60 / (p.bpm * this.factor);
    }
    secToBeat(sec) {
        const p = this.segmentForSec(sec);
        return p.beat + (sec - p.sec) * p.bpm * this.factor / 60;
    }
    bpmAt(beat) {
        return this.segmentForBeat(beat).bpm;
    }
    secPerBeatAt(beat) {
        return 60 / (this.bpmAt(beat) * this.factor);
    }
    durationSec(startBeat, durationBeats) {
        return this.beatToSec(startBeat + durationBeats) - this.beatToSec(startBeat);
    }
}
export function timeSignatureAt(sigs, beat) {
    let cur = sigs[0] ?? {
        beat: 0,
        numerator: 4,
        denominator: 4
    };
    for (const s of sigs)if (s.beat <= beat + 1e-9) cur = s;
    return cur;
}
export function measureLengthBeats(ts) {
    return ts.numerator * 4 / ts.denominator;
}
export function metronomeBeats(score, fromBeat, toBeat, subdivision = 1) {
    const out = [];
    for (const m of score.measures){
        if (m.startBeat + m.lengthBeats <= fromBeat || m.startBeat >= toBeat) continue;
        const ts = timeSignatureAt(score.timeSignatures, m.startBeat);
        const compound = ts.denominator === 8 && ts.numerator % 3 === 0 && ts.numerator > 3;
        const pulse = compound ? 1.5 : 4 / ts.denominator;
        const step = pulse / subdivision;
        for(let b = 0; b < m.lengthBeats - 1e-6; b += step){
            const beat = m.startBeat + b;
            if (beat < fromBeat - 1e-6 || beat >= toBeat - 1e-6) continue;
            const onPulse = Math.abs(b / pulse - Math.round(b / pulse)) < 1e-6;
            out.push({
                beat,
                accent: b < 1e-6,
                sub: !onPulse
            });
        }
    }
    return out;
}
export function scoreEndBeat(score) {
    const lastMeasure = score.measures[score.measures.length - 1];
    let end = lastMeasure ? lastMeasure.startBeat + lastMeasure.lengthBeats : 0;
    for (const n of score.notes)end = Math.max(end, n.startBeat + n.durationBeats);
    return end;
}
export function measureAtBeat(score, beat) {
    const ms = score.measures;
    let lo = 0;
    let hi = ms.length - 1;
    if (hi < 0) return 0;
    while(lo < hi){
        const mid = lo + hi + 1 >> 1;
        if (ms[mid].startBeat <= beat + 1e-9) lo = mid;
        else hi = mid - 1;
    }
    return ms[lo].index;
}
export function buildMeasures(sigs, endBeat) {
    const measures = [];
    let beat = 0;
    let i = 0;
    const sorted = [
        ...sigs
    ].sort((a, b)=>a.beat - b.beat);
    if (sorted.length === 0) sorted.push({
        beat: 0,
        numerator: 4,
        denominator: 4
    });
    while(beat < endBeat - 1e-6 || measures.length === 0){
        const ts = timeSignatureAt(sorted, beat);
        const len = measureLengthBeats(ts);
        measures.push({
            index: i,
            startBeat: beat,
            lengthBeats: len,
            number: i + 1
        });
        beat += len;
        i++;
        if (i > 100000) break;
    }
    return measures;
}
