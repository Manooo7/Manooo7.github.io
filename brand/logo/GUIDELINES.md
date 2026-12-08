# QCsaber logo: usage guide

**The idea.** A cast square Q whose tail is a sabre leaving the counter. The Q and the blade are one shape, so the name
reads as the mark. Square walls and 45-degree cuts come from the site's Formwork system (concrete, ink, one safety orange).

## Files

| Use | File |
|---|---|
| Symbol, full colour (on concrete or white) | `qcsaber-symbol.svg` |
| Symbol, reversed (on ink) | `qcsaber-symbol-reversed.svg` |
| Symbol, one colour ink | `qcsaber-symbol-ink.svg`, `export/qcsaber-symbol-black.svg` |
| Symbol, one colour white / orange | `export/qcsaber-symbol-white.svg`, `export/qcsaber-symbol-mono-f65311.svg` |
| Small-size cut (24 px and below) | `qcsaber-symbol-small.svg`, `qcsaber-symbol-small-ink.svg` |
| Horizontal lockup | `qcsaber-horizontal.svg`, `-reversed`, `-ink`; PNGs in `export/` |
| Stacked lockup | `qcsaber-stacked.svg`, `-reversed`; PNGs in `export/` |
| Wordmark only | `qcsaber-wordmark.svg`, `-reversed` |
| Icon tile (app icon, avatar) | `qcsaber-icon-tile.svg` |
| Web icons | `export/favicon.svg`, `favicon.ico`, `favicon-16/32/48.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png`, `site.webmanifest` |

Every SVG is outlined geometry: no live text, no fonts to install, no filters or gradients.

## Colour

| Name | HEX | RGB | Role |
|---|---|---|---|
| Ink | `#111114` | 17 17 20 | The Q, the wordmark |
| Safety orange | `#f65311` | 246 83 17 | The sabre and the wordmark's Q tail, nothing else |
| Concrete | `#adaaa5` | 173 170 165 | Background; the Q on reversed versions |

Orange appears only on the blade. On concrete the orange is close in lightness to the background, so the ink Q carries
recognition and the blade is the accent; where the blade must stand alone (a stamp, an embroidery thread), use the
one-colour ink version.

## Clear space and minimum size

- Clear space on every side: one Q wall (the wall thickness of the Q). The lockup files already include it.
- Symbol: full drawing from 32 px up; the small-size cut from 24 px down; never below 16 px.
- Horizontal lockup: 96 px wide minimum on screen, 25 mm in print. Below that, use the symbol alone.

## Lockups

- Horizontal: the wordmark's cap height is 0.6 of the Q square, centred on it; the gap is 0.3 of the square, measured
  from the square (the sabre tip hangs into the gap).
- Stacked: the wordmark is 1.9 times the width of the Q square, centred under it.
- Do not set "QCsaber" in another typeface next to the symbol; use the wordmark file.

## Don't

- Recolour the Q orange or the blade ink in the colour version; don't add a third colour.
- Rotate, flip or redraw the blade at another angle; it leaves at exactly 45 degrees.
- Round the corners, add shadows, glows, outlines or gradients.
- Put the full-colour version on ink (use reversed) or on busy photographs without an ink or concrete field.
- Stretch, condense or re-space the wordmark.

## Handover notes

- Wordmark letters are drawn for this logo (square-cut capitals on a 184-unit cap height, 32-unit stems, 45 and
  60-degree diagonals); no font licence is involved.
- Tests run: SVG audit (all masters 98 to 100), 16/24/32/64 px renders, one-colour, reversed, mock-ups.
- Not done: a trademark search. Search before any use beyond the personal site.
- Masters are generated from geometry; source script kept with the kit as `make_kit.py`.
