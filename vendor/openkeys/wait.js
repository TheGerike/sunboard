// Az OpenKeys projektből (MIT, © 2026 Paul Joshi and OpenKeys contributors): src/core/follow/wait.ts, típusok nélkül. Lásd LICENSE.
import { buildMoments, buildScoreEvents } from './events.js';
export class WaitFollower {
    opts;
    kind = 'wait';
    timingJudged = false;
    moments;
    index = 0;
    pass = 0;
    struck = new Map();
    firstWrong = null;
    results = new Map();
    prevBeat;
    moveTime = -1;
    done = false;
    constructor(notes, opts){
        this.opts = opts;
        this.moments = buildMoments(buildScoreEvents(notes));
        this.prevBeat = this.moments[0]?.startBeat ?? 0;
        if (this.moments.length === 0) this.done = true;
    }
    get current() {
        return this.moments[this.index] ?? null;
    }
    onNote(e) {
        if (e.kind !== 'noteOn' || this.done) return [];
        if (e.confidence < this.opts.minConfidence) return [];
        return this.strike(e.midi, e.time, e.confidence);
    }
    strike(midi, time, confidence) {
        const cur = this.current;
        if (!cur) return [];
        const note = cur.notes.find((n)=>n.midi === midi);
        const out = [];
        if (!note) {
            const prev = this.moments[this.index - 1];
            if (prev && prev.notes.some((n)=>n.midi === midi) && time - this.moveTime < 0.25) return [];
            if (!this.firstWrong) this.firstWrong = {
                midi,
                time
            };
            const near = nearestByPitch(cur.notes.filter((n)=>!this.struck.has(n.midi)), midi) ?? nearestByPitch(cur.notes, midi);
            out.push({
                type: 'wrong',
                midi,
                nearNoteId: near?.id,
                time,
                confidence
            });
            return out;
        }
        if (!this.struck.has(midi)) {
            const prevResult = this.results.get(note.id);
            const r = {
                noteId: note.id,
                midi,
                hand: note.hand,
                measure: note.measure,
                startBeat: note.startBeat,
                verdict: this.firstWrong ? 'wrong' : 'perfect',
                playedMidi: this.firstWrong?.midi,
                playedTime: time,
                confidence
            };
            if (!prevResult || this.pass === 0 || r.verdict === 'perfect') this.results.set(note.id, r);
            out.push({
                type: 'hit',
                noteId: note.id,
                midi,
                verdict: r.verdict === 'perfect' ? 'perfect' : 'ok',
                time
            });
        }
        this.struck.set(midi, time);
        if (cur.notes.every((n)=>this.struck.has(n.midi))) {
            const times = cur.notes.map((n)=>this.struck.get(n.midi));
            const spread = Math.max(...times) - Math.min(...times);
            const held = cur.notes.every((n)=>this.struck.get(n.midi) >= time - this.opts.chordWindow || this.opts.isHeld(n.midi, time));
            if (spread <= this.opts.chordWindow || held) {
                out.push(...this.advance(time));
            } else {
                for (const n of cur.notes)if (!this.opts.isHeld(n.midi, time) && this.struck.get(n.midi) < time - this.opts.chordWindow) this.struck.delete(n.midi);
            }
        }
        return out;
    }
    advance(time) {
        this.prevBeat = this.viewBeat(time);
        this.moveTime = time;
        this.index++;
        this.struck.clear();
        this.firstWrong = null;
        if (this.index >= this.moments.length) {
            if (this.opts.loop) {
                this.index = 0;
                this.pass++;
                return [
                    {
                        type: 'advance',
                        eventIndex: 0
                    }
                ];
            }
            this.done = true;
            return [
                {
                    type: 'advance',
                    eventIndex: this.index
                },
                {
                    type: 'done'
                }
            ];
        }
        return [
            {
                type: 'advance',
                eventIndex: this.index
            }
        ];
    }
    skip(now) {
        const cur = this.current;
        if (!cur) return [];
        const out = [];
        for (const n of cur.notes){
            if (!this.results.has(n.id)) {
                this.results.set(n.id, {
                    noteId: n.id,
                    midi: n.midi,
                    hand: n.hand,
                    measure: n.measure,
                    startBeat: n.startBeat,
                    verdict: 'missed',
                    confidence: 1
                });
                out.push({
                    type: 'miss',
                    noteId: n.id,
                    midi: n.midi
                });
            }
        }
        return [
            ...out,
            ...this.advance(now)
        ];
    }
    tick() {
        return [];
    }
    viewBeat(now) {
        const target = this.current?.startBeat ?? this.moments[this.moments.length - 1]?.startBeat ?? 0;
        if (this.moveTime < 0) return target;
        const from = this.prevBeat > target ? target : this.prevBeat;
        const glide = Math.min(0.36, 0.16 + 0.05 * (target - from));
        const k = Math.min(1, Math.max(0, (now - this.moveTime) / glide));
        const ease = 1 - (1 - k) * (1 - k);
        return from + (target - from) * ease;
    }
    upcoming() {
        const cur = this.current;
        if (!cur) return [];
        return [
            {
                ...cur,
                notes: cur.notes.filter((n)=>!this.struck.has(n.midi))
            }
        ];
    }
    expectedNear(now) {
        const cur = this.current;
        return cur ? cur.notes.filter((n)=>!this.struck.has(n.midi)).map((n)=>({
                id: n.id,
                midi: n.midi,
                time: now,
                beat: n.startBeat
            })) : [];
    }
    finish() {
        return {
            results: [
                ...this.results.values()
            ],
            extras: []
        };
    }
}
function nearestByPitch(notes, midi) {
    let best;
    for (const n of notes)if (!best || Math.abs(n.midi - midi) < Math.abs(best.midi - midi)) best = n;
    return best;
}
