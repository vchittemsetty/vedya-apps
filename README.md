# Vedya Store apps, rebuilt (batch 1)

Rebuilt from scratch as Progressive Web Apps (PWAs). Plain HTML, CSS and JavaScript with no build tools or libraries, so they run offline after the first visit. PWABuilder turns each one into a Microsoft Store MSIX package.

| App | Folder | Store listing it replaces |
|---|---|---|
| Sunny Sudoku | `sudoku/` | sunny sudoku, 9WZDNCRDC2HM |
| KIDS Addition Game | `kids-addition/` | 9WZDNCRDCG7J |
| KIDS Subtraction Game | `kids-subtraction/` | 9WZDNCRDCG1W |
| KIDS Multiplication Game | `kids-multiplication/` | 9WZDNCRDCGJ9 |
| KIDS Division Game | `kids-division/` | 9WZDNCRDC2HN |

## What's in them

**Sunny Sudoku**
- Easy, Medium, Hard and Expert levels (about 40, 32, 27 and 24 starting numbers).
- Every puzzle is checked to have exactly one solution.
- Pencil notes, undo, erase and hints.
- Wrong entries show in red and count as mistakes.
- Matching numbers and the selected cell's row, column and box are highlighted.
- The number pad shows how many of each number are left.
- Timer, auto-save, keyboard play (1-9, arrow keys, N for notes, Ctrl+Z), and light and dark themes.

**KIDS math games.** All four are built from one source in `kids-math/src/` by `node kids-math/build.mjs`, which writes the four app folders at the top of this repository. Edit `src/`, then rebuild; don't edit the generated folders.
- Three levels each, with 10 questions per round.
- Big on-screen keypad, and keyboard entry also works.
- A wrong first answer shows a picture hint: dots for + and −, equal groups for × and ÷. A second wrong answer shows the right answer.
- Score is 0 to 3 stars, and the best result for each level is saved.
- Optional sounds, no ads, no data collection.

## Tests run
- Sudoku engine: 80 generated puzzles across all levels. All had exactly one solution and matched their stored solution.
- Math questions: 6,000 rounds across all operations and levels. Every answer was a whole number of 0 or more. Ranges: addition easy 0 to 10, subtraction never negative, division always exact.
- Browser (headless Chrome):
  - Sudoku: a wrong entry is flagged, notes show, and solving the board opens the "Solved!" dialog.
  - Math games: a full round on Easy and Hard in all four games. Scoring was correct: a wrong-then-right answer isn't counted, and a second miss shows the answer.
  - The offline service worker registers, and there were no console errors.

## Publishing steps

1. **Hosting.** This repository is served by GitHub Pages at https://vchittemsetty.github.io/vedya-apps/ (app URLs: `/sudoku/`, `/kids-addition/`, `/kids-subtraction/`, `/kids-multiplication/`, `/kids-division/`; privacy policy: `/privacy.html`).
2. **Package with PWABuilder.** Go to https://www.pwabuilder.com, enter the app's URL, then choose Package for stores, then Windows. Fill in the three identity values from the table below. It produces an `.msixbundle` (plus a classic package).
3. **Submit in Partner Center.** Open the existing product, then Start update (or Start submission), then Packages. Upload the bundle and refresh the listing text and screenshots. Set Age ratings (the KIDS games suit the "Kids" audience), then Submit.

Package identity values, read from each product's Product identity page in Partner Center:

| App | Package/Identity/Name | Publisher | PublisherDisplayName |
|---|---|---|---|
| Sunny Sudoku | `10467Vedya.sunnysudoku` | `CN=568A67C3-0017-4F54-AD05-8E162766202F` | Vedya |
| KIDS Addition | `10467Vedya.KIDSAdditionGame` | same | Vedya |
| KIDS Subtraction | `10467Vedya.KIDSSubtractionGame` | same | Vedya |
| KIDS Multiplication | `10467Vedya.KIDSMultiplicationGame` | same | Vedya |
| KIDS Division | `10467Vedya.KIDSDivisionGame` | same | Vedya |

Privacy policy URL for all five listings: https://vchittemsetty.github.io/vedya-apps/privacy.html

References: [Microsoft Learn: Publish a PWA to the Microsoft Store](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/microsoft-store), [PWABuilder: finding your publisher info](https://github.com/pwa-builder/pwabuilder-windows-chromium-docs/blob/master/find-publisher.md).

## Run locally
Run `python3 -m http.server 8080` in this folder, then open http://localhost:8080/sudoku/ or http://localhost:8080/kids-addition/.
