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

## Batch 2

Five more originals, rebuilt the same way. Shared styles live in `tools/base.css`; `node tools/build-batch2.mjs` copies them in and writes each app's manifest, service worker and icons. The app code itself (`index.html`, `app.js`, `app.css` and so on) is written by hand in each folder.

| App | Folder | Store listing it replaces |
|---|---|---|
| Vedya Who's First | `whos-first/` | Who's first, 9WZDNCRDCG0R |
| Vedya Code Breaker | `code-breaker/` | Mastermind - A Mind teaser game, 9WZDNCRDCGZW (renamed, since "Mastermind" is a trademark) |
| Vedya Hangman | `hangman/` | Hang Man Game, 9WZDNCRDCGPK |
| Vedya Yes or No | `yes-or-no/` | Yes or No, 9WZDNCRDCG5V |
| Vedya All-in-One Math | `all-in-one-math/` | all in one math, 9WZDNCRDCGRF |

- **Who's First:** a fair random turn order for 1 to 12 players, with optional names (saved on the device), or just "who starts".
- **Code Breaker:** guess the hidden color code with black and white peg clues. Easy (4 pegs, 6 colors, no repeats), Normal (repeats allowed) and Hard (5 pegs, 8 colors, 12 tries). Keyboard play.
- **Hangman:** 872 family-friendly words in 16 categories (`hangman/words.js`, written for this app), on-screen and physical keyboard, win/loss tally, no repeats of the last 50 words.
- **Yes or No:** tap for a random Yes or No, with optional "Maybe" and the last 10 answers.
- **All-in-One Math:** any mix of +, −, × and ÷, a biggest number from 5 to 1000, 10/20/50/unlimited problems, an optional Solve button, and a review of every right and wrong answer.

All randomness uses `crypto.getRandomValues` without modulo bias. Tests: Code Breaker scoring on hand-checked cases and 2,000 generated codes per level; 36,000 math problems (all whole, never negative); and a headless Chrome run through every app (`/home/user/tools/e2e-batch2.js`) with no console errors.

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
