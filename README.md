# Chumi's Cards

A phone-first gallery of scanned cards. Tap a card to view it full size, swipe to browse, and search by name. Exact duplicate scans share one tile with an **x2** / **x3** badge. Different cards of the same Pokémon stay as separate tiles.

This folder is the site root (ready for GitHub Pages). No build step is needed to view the site after images have been generated.

## Preview locally

From this folder:

```bash
python3 -m http.server 4173
```

Then open [http://127.0.0.1:4173/](http://127.0.0.1:4173/).

## Add more scans later

1. Crop and name each new photo `NN-name.jpg` (for example `46-pikachu.jpg` or `47-galarian-ponyta.jpg`).
2. Put them in a folder with the other scans.
3. From this site folder, rebuild thumbs, full-size images, and `cards.json`:

```bash
python3 build.py --src /path/to/cards
```

The script writes optimized JPEGs to `img/thumbs/` (~400px wide) and `img/full/` (longest side at most 1200px, never upscaled), quality 82. Originals are not copied into the site.


## Exact duplicates

Same-name cards are **not** stacked automatically. Only groups listed in `dupes.json` share a tile. That file is a JSON list of filename groups:

```json
[
  ["11-hatenna.jpg", "15-hatenna.jpg"]
]
```

Add a new group when two scans are truly the same card. Then rebuild.

## Notes

- No tracking and no external CDNs. A small service worker caches the page and images after you visit them, so it keeps working reasonably well offline.
- Title typography uses a simple card icon, not any official Pokémon logo.

## Names out loud

Tap the printed name at the top of a card to play the same name clip used by [Pokédex Terminal v5](https://nasoteisoy.github.io/ChummyPokeDex/) — the files in `audio/names/`. A speaker button in the viewer also replays the name. Tap a printed attack or Ability name to hear that move. Opening and swiping stay silent. The header mute icon is saved in the browser.

Galarian Meowth has no matching clip there, so the browser reads “Galarian Meowth” aloud instead. To rebuild audio paths after adding scans, keep `audio/national-ids.json` and `audio/form-overrides.json` next to the clips, then run `build.py`.
