# Sün-zongora

Zongorázós játék sünikkel, Roland FP-10-hez, iPad Minire és iPhone-ra. Az eljátszott dallamból kotta lesz, a kottát a játék a gyerek szintjéhez igazítja, és a süni a jól lejátszott hangokon megy haza.

**Játék:** https://thegerike.github.io/sunboard/ (iPaden és iPhone-on a MIDIWeb Browser alkalmazásban, mert a Safari nem támogatja a Web MIDI-t). **Zongora kapcsolatpróbája:** `proba/`

Tiszta HTML, CSS és JavaScript, építőeszköz és külső szolgáltatás nélkül.

- `js/transcribe.js`: hangokból ütemrács, hangnem, kezek
- `js/import.js`: kész kotta (MusicXML, MXL, MIDI) betöltése a saját eszközről
- `js/levels.js`: a szintek (`LEVELS`), a kapcsolók (`FIELDS`) és a szintre igazítás; új szint egy új sor
- `js/songs.js`: a kezdő dalok
- `js/app.js`, `js/sheet.js`, `js/io.js`: felület, kottarajz, zongora és hang

Próbák: `node --test` (Node 20+). Átvett részek és licencek: [NOTICE.md](NOTICE.md).
