# Lines of Action Helper

1. Go here: https://bracketdash.github.io/lines-of-action/
2. See the best move: a ringed piece, and a ringed spot where it should go (a faint piece, or an enemy one to take).
3. To move, tap a piece, then one of the dots. The line above the board counts each side's pieces and groups: getting down to one group wins.
4. The last move is in yellow, and pieces slide where they're going. The arrow at the top right switches between normal and fast. (If your device is set to reduce motion, pieces just change places.)
5. Sitting on White's side? The arrows beside whose turn it is turn the board around.
6. To match a game already in progress, tap Edit board and tap squares to change them, then Done. Switch whose turn it is at any time and undo moves (on a phone, with the arrow beside whose turn it is).
7. Or play against MinnieMax: the control bar has a row for each player, P1 (black) and P2 (white). Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. *Highlight best move* sits under the rows: turn it off to play without tips. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds.

MinnieMax tries every move, ranks the boards they make, and looks further into the best 20, usually five to eight moves ahead. Since it skips the rest, it says a side *should* win unless it can win with this very move.

Where it stops looking, it likes pieces that are close together, near the middle, and touching others, and it dislikes ones left alone.

The rules are the usual ones: joining up both sides with one move wins for whoever moved, a side with no move loses, and the same position three times is a draw. Some players call the first of those a draw instead.

## Built with

[MinnieMax](https://bracketdash.github.io/minnie-max/) does the thinking and draws the control bar, and [Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window and the light / dark / system switch. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `loa.js` (the rules and scoring) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/loa.test.js` plays random games and checks every move against a second, plainer version of the rules, along with groups, wins, saves and boards set by hand, and checks MinnieMax's search against a plain one. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
