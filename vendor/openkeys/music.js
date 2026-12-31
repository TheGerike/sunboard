// Az OpenKeys projektből (MIT, © 2026 Paul Joshi and OpenKeys contributors): src/core/music.ts, típusok nélkül. Lásd LICENSE.
const SHARP_NAMES = [
    'C',
    'C♯',
    'D',
    'D♯',
    'E',
    'F',
    'F♯',
    'G',
    'G♯',
    'A',
    'A♯',
    'B'
];
const FLAT_NAMES = [
    'C',
    'D♭',
    'D',
    'E♭',
    'E',
    'F',
    'G♭',
    'G',
    'A♭',
    'A',
    'B♭',
    'B'
];
const ASCII_SHARP = [
    'C',
    'C#',
    'D',
    'D#',
    'E',
    'F',
    'F#',
    'G',
    'G#',
    'A',
    'A#',
    'B'
];
export const MIDI_MIN = 21;
export const MIDI_MAX = 108;
export function midiToFreq(midi, a4 = 440) {
    return a4 * Math.pow(2, (midi - 69) / 12);
}
export function freqToMidi(freq, a4 = 440) {
    return 69 + 12 * Math.log2(freq / a4);
}
export function pitchClass(midi) {
    return (Math.round(midi) % 12 + 12) % 12;
}
export function octaveOf(midi) {
    return Math.floor(Math.round(midi) / 12) - 1;
}
export function midiToName(midi, preferFlats = false, withOctave = true) {
    const pc = pitchClass(midi);
    const name = preferFlats ? FLAT_NAMES[pc] : SHARP_NAMES[pc];
    return withOctave ? `${name}${octaveOf(midi)}` : name;
}
export function midiToAscii(midi) {
    return `${ASCII_SHARP[pitchClass(midi)]}${octaveOf(midi)}`;
}
const STEP_PC = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11
};
export function nameToMidi(name) {
    const m = /^([A-Ga-g])([#♯b♭]*)(-?\d+)$/.exec(name.trim());
    if (!m) return NaN;
    let pc = STEP_PC[m[1].toUpperCase()];
    for (const ch of m[2])pc += ch === '#' || ch === '♯' ? 1 : -1;
    return (parseInt(m[3], 10) + 1) * 12 + pc;
}
export function isBlackKey(midi) {
    const pc = pitchClass(midi);
    return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}
export function diatonicStep(midi, preferFlats = false) {
    const pc = pitchClass(midi);
    const oct = octaveOf(midi);
    const sharpStep = [
        0,
        0,
        1,
        1,
        2,
        3,
        3,
        4,
        4,
        5,
        5,
        6
    ][pc];
    const flatStep = [
        0,
        1,
        1,
        2,
        2,
        3,
        4,
        4,
        5,
        5,
        6,
        6
    ][pc];
    return oct * 7 + (preferFlats ? flatStep : sharpStep);
}
const MAJOR_KEYS = [
    'C♭',
    'G♭',
    'D♭',
    'A♭',
    'E♭',
    'B♭',
    'F',
    'C',
    'G',
    'D',
    'A',
    'E',
    'B',
    'F♯',
    'C♯'
];
const MINOR_KEYS = [
    'A♭',
    'E♭',
    'B♭',
    'F',
    'C',
    'G',
    'D',
    'A',
    'E',
    'B',
    'F♯',
    'C♯',
    'G♯',
    'D♯',
    'A♯'
];
export function keyName(fifths, mode) {
    const i = Math.max(-7, Math.min(7, fifths)) + 7;
    return mode === 'major' ? `${MAJOR_KEYS[i]} major` : `${MINOR_KEYS[i]} minor`;
}
export function keySignatureAccidentals(fifths) {
    const out = new Map();
    const sharpOrder = [
        5,
        0,
        7,
        2,
        9,
        4,
        11
    ];
    const flatOrder = [
        11,
        4,
        9,
        2,
        7,
        0,
        5
    ];
    if (fifths > 0) for(let i = 0; i < Math.min(7, fifths); i++)out.set(sharpOrder[i], 1);
    if (fifths < 0) for(let i = 0; i < Math.min(7, -fifths); i++)out.set(flatOrder[i], -1);
    return out;
}
export function scalePitchClasses(fifths, mode = 'major') {
    const tonicMajor = (fifths * 7 % 12 + 12) % 12;
    const tonic = mode === 'major' ? tonicMajor : (tonicMajor + 9) % 12;
    const steps = mode === 'major' ? [
        0,
        2,
        4,
        5,
        7,
        9,
        11
    ] : [
        0,
        2,
        3,
        5,
        7,
        8,
        10
    ];
    return steps.map((s)=>(tonic + s) % 12);
}
export function clamp(x, lo, hi) {
    return x < lo ? lo : x > hi ? hi : x;
}
export function median(values) {
    if (values.length === 0) return NaN;
    const s = [
        ...values
    ].sort((a, b)=>a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function quantile(values, q) {
    if (values.length === 0) return NaN;
    const s = [
        ...values
    ].sort((a, b)=>a - b);
    const pos = clamp(q, 0, 1) * (s.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}
export function mean(values) {
    if (values.length === 0) return NaN;
    let s = 0;
    for (const v of values)s += v;
    return s / values.length;
}
export const DYNAMIC_VELOCITY = {
    ppp: 0.16,
    pp: 0.26,
    p: 0.38,
    mp: 0.5,
    mf: 0.62,
    f: 0.75,
    ff: 0.87,
    fff: 0.96
};
