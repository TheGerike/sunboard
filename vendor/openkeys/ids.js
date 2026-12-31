// Az OpenKeys projektből (MIT, © 2026 Paul Joshi and OpenKeys contributors): src/core/score/ids.ts, típusok nélkül. Lásd LICENSE.
let counter = 0;
export function makeId(prefix = 's') {
    counter = (counter + 1) % 1e6;
    const rand = Math.floor(Math.random() * 1e9).toString(36);
    return `${prefix}-${Date.now().toString(36)}-${rand}${counter.toString(36)}`;
}
export function hashId(text, prefix = 's') {
    let h = 0x811c9dc5;
    for(let i = 0; i < text.length; i++){
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return `${prefix}-${(h >>> 0).toString(36)}`;
}
