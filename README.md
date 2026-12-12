# als2score

Ableton Live Set (`.als`) → orchestral score as MusicXML, entirely in the browser.

Reads MIDI clips from the Arrangement directly from the gzipped XML of a saved Live Set
(track names, groups, tempo, time signatures, locators), maps tracks to orchestral parts
and writes MusicXML 4.0 for engraving in MuseScore. The `.als` never leaves the computer:
parsing, notation and the Verovio preview all run locally in Web Workers.

## Use (web)

1. **Otevřít .als** – the track table shows Live groups and a suggested mapping
   (status OK / SAMPLE / X, target parts, split / double / octaves, note).
2. Adjust settings (grid, triplets, swing, key, rehearsal marks, range, title, version, language).
   Every change re-renders after 300 ms.
3. Check the preview; click a warning with a bar number to jump to its page.
4. **Stáhnout …musicxml** and open it in MuseScore.

The mapping profile is remembered per set name in the browser (localStorage).
**Profil ⤓ / ⤒** exports / imports it as `<set>.als2score.json` (hand-over to another computer
or person); importing onto a newer version of the set reports new and missing tracks.
**Poznámka pro vývoj** saves `als2score-poznamka-<date>.json` (profile, warnings, your note – no notes, no `.als`).

## Develop

```sh
npm install
npm run dev          # http://localhost:5173
npm test             # Vitest (core, schema, web helpers; real sets via local/config.json)
npm run typecheck
```

CLI (same core as the web app):

```sh
npm run -s cli -- score "<set.als>" --out out/ --title "Global Expansion" [--profile p.json]
npm run -s cli -- suggest "<set.als>" --out p.json
npm run -s cli -- compare ours.musicxml corrected.musicxml [--map map.json]
npm run -s cli -- regress [--dry]   # pairs from local/config.json; exit 1 when corrections grow
```

## Build (static)

```sh
npm run build        # → dist/
npx vite preview     # serve dist/ locally to check it
```

`dist/` is a plain static site with relative paths (`base: './'`): it can be served from any
folder or sub-path. Verovio's WASM is embedded in the preview worker bundle (~8 MB), so there
is no separate `.wasm` to configure. Pushes to `main` deploy it to GitHub Pages
(`.github/workflows/pages.yml`).
