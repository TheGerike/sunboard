// Kottarajz OpenSheetMusicDisplay-jel, a hangok megjelölésével.
import { exportMusicXml } from '../vendor/openkeys/export-musicxml.js';
const near = (a, b) => Math.abs(a - b) < .02;
export class Sheet {
  constructor(host) { this.host = host; this.heads = new Map(); this.token = 0; }
  async show(score, zoom = 1) {
    const my = ++this.token; this.score = score; this.zoom = zoom; this.heads.clear();
    const box = document.createElement('div'); box.className = 'osmd'; this.host.replaceChildren(box); this.host.scrollTop = 0;
    if (!score.notes.length) return;
    const o = new window.opensheetmusicdisplay.OpenSheetMusicDisplay(box, { autoResize: false, backend: 'svg', drawTitle: false, drawSubtitle: false, drawComposer: false, drawPartNames: false, drawMeasureNumbers: false, drawingParameters: 'compacttight', followCursor: false, autoBeam: true, autoBeamOptions: { beam_rests: false, maintain_stem_directions: false } });
    o.EngravingRules.MetronomeMarksDrawn = false; o.EngravingRules.StretchLastSystemLine = true; o.EngravingRules.PageLeftMargin = 1; o.EngravingRules.PageRightMargin = 1; o.EngravingRules.PageTopMargin = 2; o.EngravingRules.PageBottomMargin = 1;
    await o.load(exportMusicXml(score, { title: false })); if (my !== this.token) return;
    o.zoom = zoom; o.render();
    // a kirajzolt kottafejek és a hangjaink párosítása
    for (const ms of o.GraphicSheet.MeasureList) for (const m of ms) for (const se of m?.staffEntries || []) for (const ve of se.graphicalVoiceEntries) {
      const N = ve.notes.filter(n => !n.sourceNote.isRest()).sort((a, b) => a.sourceNote.halfTone - b.sourceNote.halfTone), g = N[0]?.getSVGGElement?.(); if (!g) continue;
      const hs = [...g.querySelectorAll('.vf-notehead')].sort((a, b) => b.getBoundingClientRect().y - a.getBoundingClientRect().y);
      N.forEach((n, i) => {
        const beat = n.sourceNote.getAbsoluteTimestamp().RealValue * 4, midi = n.sourceNote.halfTone + 12;
        const s = score.notes.find(x => x.midi === midi && beat > x.startBeat - .02 && beat < x.startBeat + x.durationBeats - .02 && (hs[i] || g));
        if (s) { const l = this.heads.get(s.id) || []; l.push({ el: hs[i] || g, g, first: near(beat, s.startBeat) }); this.heads.set(s.id, l); }
      });
    }
  }
  mark(id, cls) { for (const h of this.heads.get(id) || []) { h.el.classList.remove('hit', 'now', 'oops', 'sel'); if (cls) h.el.classList.add(cls); } }
  clear() { for (const id of this.heads.keys()) this.mark(id); }
  see(id) { const h = this.heads.get(id)?.[0]; if (!h) return; const a = h.el.getBoundingClientRect(), b = this.host.getBoundingClientRect(); if (this.host.scrollHeight > this.host.clientHeight + 24 && (a.top < b.top + 30 || a.bottom > b.bottom - 40)) this.host.scrollTo({ top: this.host.scrollTop + a.top - b.top - b.height * .35, behavior: 'smooth' }); }
  at(x, y) { let best = null, d = 34; for (const [id, l] of this.heads) for (const h of l) { const r = h.el.getBoundingClientRect(), q = Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y); if (q < d) { d = q; best = id; } } return best; }
}
