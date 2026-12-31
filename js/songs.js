// Kezdő dalok: szabadon használható népdalok és régi darabok, saját leirattal. Hang:hossz negyedben, | az ütemhatár (csak olvasáshoz), - szünet.
const P = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, H: 11 };
export function parse(txt, h = 'R') {
  let b = 0; const out = [];
  for (const w of txt.trim().split(/\s+/)) { if (w === '|') continue; const [, n, s, o, l] = w.match(/^([A-H-])(#|b)?(\d)?(?::([\d.]+))?$/), d = +(l || 1); if (n !== '-') out.push({ m: 12 * (+o + 1) + P[n] + (s === '#' ? 1 : s === 'b' ? -1 : 0), b, d, h }); b += d; }
  return out;
}
const S = (id, title, from, bpm, beats, fifths, r, l) => ({ id, title, from, bpm, beats, fifths, mode: 'major', notes: [...parse(r), ...(l ? parse(l, 'L') : [])] });
export const SONGS = [
  S('boci', 'Boci, boci tarka', 'magyar gyerekdal', 84, 2, 0, 'C4:.5 E4:.5 C4:.5 E4:.5 | G4 G4 | C4:.5 E4:.5 C4:.5 E4:.5 | G4 G4 | C5:.5 H4:.5 A4:.5 G4:.5 | F4 A4 | G4:.5 F4:.5 E4:.5 D4:.5 | C4 C4'),
  S('janos', 'János bácsi', 'francia népdal', 100, 4, 0, 'C4 D4 E4 C4 | C4 D4 E4 C4 | E4 F4 G4:2 | E4 F4 G4:2 | G4:.5 A4:.5 G4:.5 F4:.5 E4 C4 | G4:.5 A4:.5 G4:.5 F4:.5 E4 C4 | C4 G3 C4:2 | C4 G3 C4:2'),
  S('orom', 'Örömóda', 'Beethoven', 104, 4, 0, 'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:.5 D4:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:.5 C4:2'),
  S('csillag', 'Ragyogj, kis csillag', 'francia dallam', 96, 4, 0, 'C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2 | G4 G4 F4 F4 | E4 E4 D4:2 | G4 G4 F4 F4 | E4 E4 D4:2 | C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2'),
  S('csengo', 'Csengőszó', 'J. L. Pierpont', 120, 4, 0, 'E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 | F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 | E4 D4 D4 E4 | D4:2 G4:2 | E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 | F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 | G4 G4 F4 D4 | C4:4'),
  S('menuett', 'G-dúr menüett', 'C. Petzold', 112, 3, 1, 'D5 G4:.5 A4:.5 H4:.5 C5:.5 | D5 G4 G4 | E5 C5:.5 D5:.5 E5:.5 F#5:.5 | G5 G4 G4 | C5 D5:.5 C5:.5 H4:.5 A4:.5 | H4 C5:.5 H4:.5 A4:.5 G4:.5 | F#4 G4:.5 A4:.5 H4:.5 G4:.5 | A4:3', 'G3:2 A3 | H3:3 | C4:3 | H3:3 | A3:3 | G3:3 | D4 H3 G3 | D4 D3:.5 C4:.5 H3:.5 A3:.5')];
