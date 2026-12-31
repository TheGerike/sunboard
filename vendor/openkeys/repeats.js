// Az OpenKeys projektből (MIT, © 2026 Paul Joshi and OpenKeys contributors): src/core/score/repeats.ts, típusok nélkül. Lásd LICENSE.
export function unrollRepeats(measures) {
    const order = [];
    const n = measures.length;
    let i = 0;
    let repeatStart = 0;
    let pass = 1;
    let jumpedBack = false;
    let afterJump = false;
    const backCount = new Map();
    let guard = 0;
    while(i < n && guard++ < 100000){
        const m = measures[i];
        if (m.repeatForward && !jumpedBack) {
            repeatStart = i;
            pass = 1;
        }
        jumpedBack = false;
        if (m.endings && m.endings.length) {
            const wanted = afterJump ? lastEndingNumber(measures, i) : pass;
            if (!m.endings.includes(wanted)) {
                i++;
                continue;
            }
        }
        order.push(i);
        if (afterJump && m.fine) break;
        if (afterJump && m.toCoda) {
            const codaAt = findForward(measures, i + 1, (x)=>!!x.coda);
            if (codaAt >= 0) {
                i = codaAt;
                continue;
            }
        }
        if (m.repeatBackward && !afterJump) {
            const times = m.repeatBackward;
            const done = backCount.get(i) ?? 1;
            if (done < times) {
                backCount.set(i, done + 1);
                i = repeatStart;
                pass++;
                jumpedBack = true;
                continue;
            }
        }
        if ((m.daCapo || m.dalSegno) && !afterJump) {
            afterJump = true;
            if (m.daCapo) i = 0;
            else {
                const s = measures.findIndex((x)=>x.segno);
                i = s >= 0 ? s : 0;
            }
            jumpedBack = true;
            pass = 1;
            continue;
        }
        i++;
    }
    return order;
}
function findForward(ms, from, pred) {
    for(let k = from; k < ms.length; k++)if (pred(ms[k])) return k;
    return -1;
}
function lastEndingNumber(ms, i) {
    let lo = i;
    while(lo > 0 && ms[lo - 1].endings?.length)lo--;
    let hi = i;
    while(hi < ms.length - 1 && ms[hi + 1].endings?.length)hi++;
    let max = 1;
    for(let k = lo; k <= hi; k++)for (const e of ms[k].endings ?? [])max = Math.max(max, e);
    return max;
}
