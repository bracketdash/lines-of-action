/* Lines of Action rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * A state is { b, w }:
 *   b  the 64 squares, row by row from the top: "b" a black piece, "w" a white one, "." empty
 *   w  "" while the game is on, or "b" or "w" for who has won
 * Player 1 is black and moves first. A move is { from, to }.
 */
(function (root) {
  "use strict";

  const WIN = 100000, SIZE = 64;
  const START = ".bbbbbb." + "w......w".repeat(6) + ".bbbbbb.";
  const NAMES = { b: "Black", w: "White" };

  const other = (player) => (player === 1 ? 2 : 1);
  const symbolOf = (player) => (player === 1 ? "b" : "w");
  const initialState = () => ({ b: START, w: "" });
  const isOver = (state) => state.w !== "";

  /* The four lines through each square, and each square's neighbors. */
  const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];
  const LINES = [], LINE_AT = Array.from({ length: SIZE }, () => []); // LINE_AT[square] = [[line, place in it] × 4]
  DIRECTIONS.forEach(([dr, dc], d) => {
    for (let i = 0; i < SIZE; i++) {
      const r = i >> 3, c = i & 7, br = r - dr, bc = c - dc;
      if (br >= 0 && br < 8 && bc >= 0 && bc < 8) continue; // not where a line starts
      const line = [];
      for (let x = r, y = c; x >= 0 && x < 8 && y >= 0 && y < 8; x += dr, y += dc) {
        LINE_AT[x * 8 + y][d] = [LINES.length, line.length];
        line.push(x * 8 + y);
      }
      LINES.push(line);
    }
  });
  const NEIGHBORS = Array.from({ length: SIZE }, (_, i) => {
    const out = [];
    for (let r = (i >> 3) - 1; r <= (i >> 3) + 1; r++) for (let c = (i & 7) - 1; c <= (i & 7) + 1; c++) if (r >= 0 && r < 8 && c >= 0 && c < 8 && r * 8 + c !== i) out.push(r * 8 + c);
    return out;
  });

  /** How many pieces are on each line, of either color. */
  function countLines(b) {
    const n = new Array(LINES.length).fill(0);
    for (let i = 0; i < SIZE; i++) if (b[i] !== ".") for (const [line] of LINE_AT[i]) n[line]++;
    return n;
  }

  /** Every legal move: as many squares as there are pieces on the line, over your own but not over theirs. */
  function allMoves(state, player) {
    if (state.w) return [];
    const { b } = state, s = symbolOf(player), t = symbolOf(other(player)), n = countLines(b), out = [];
    for (let from = 0; from < SIZE; from++) {
      if (b[from] !== s) continue;
      for (const [line, at] of LINE_AT[from]) {
        const squares = LINES[line], far = n[line];
        for (const step of [-1, 1]) {
          const to = squares[at + step * far];
          if (to === undefined || b[to] === s) continue;
          let clear = true;
          for (let k = 1; k < far; k++) if (b[squares[at + step * k]] === t) { clear = false; break; }
          if (clear) out.push({ from, to });
        }
      }
    }
    return out;
  }

  const sameMove = (a, b) => !!a && !!b && a.from === b.from && a.to === b.to;
  const isLegal = (state, player, move) => allMoves(state, player).some((m) => sameMove(m, move));

  function after(b, { from, to }) {
    const s = b[from], lo = Math.min(from, to), hi = Math.max(from, to);
    return b.slice(0, lo) + (lo === from ? "." : s) + b.slice(lo + 1, hi) + (hi === from ? "." : s) + b.slice(hi + 1);
  }

  /** The groups a side's pieces are in, joined in any of the eight directions. */
  function groupsOf(b, s) {
    const seen = new Set(), out = [];
    for (let i = 0; i < SIZE; i++) {
      if (b[i] !== s || seen.has(i)) continue;
      const group = [i];
      seen.add(i);
      for (const x of group) for (const y of NEIGHBORS[x]) if (b[y] === s && !seen.has(y)) { seen.add(y); group.push(y); }
      out.push(group);
    }
    return out;
  }

  /** Are all of a side's pieces joined up? */
  function isJoined(b, s) {
    const first = b.indexOf(s);
    if (first < 0) return false;
    let total = 0;
    for (let i = first; i < SIZE; i++) if (b[i] === s) total++;
    if (total === 1) return true;
    const seen = new Uint8Array(SIZE), list = [first];
    seen[first] = 1;
    for (let k = 0; k < list.length; k++) for (const y of NEIGHBORS[list[k]]) if (!seen[y] && b[y] === s) { seen[y] = 1; list.push(y); }
    return list.length === total;
  }

  /** Who has won, just after `player` moved. When a move joins up both sides, it's whoever made it. */
  function winnerOf(b, player) {
    const s = symbolOf(player), t = symbolOf(other(player));
    return isJoined(b, s) ? s : isJoined(b, t) ? t : "";
  }

  function getNextState(state, player, move) {
    const b = after(state.b, move), next = { b, w: winnerOf(b, player) };
    if (!next.w && !allMoves(next, other(player)).length) next.w = symbolOf(player); // with no move to make, you've lost
    return { state: next, player: other(player) };
  }

  /* ---------- scoring for MinnieMax ---------- */

  // What things are worth. Found by playing thousands of games.
  const WEIGHTS = { spread: 14, middle: 1.2, joined: 3, alone: 6, move: 0.5, wide: 20 };
  const MIDDLE = Array.from({ length: SIZE }, (_, i) => Math.min(i >> 3, 7 - (i >> 3), 2) + Math.min(i & 7, 7 - (i & 7), 2));
  // The least a number of pieces can be spread out, going around the one in the middle: 8 at one step, 16 at two.
  const LEAST = Array.from({ length: 13 }, (_, n) => (n <= 9 ? n - 1 : 8 + (n - 9) * 2));

  /** What a side has: pieces close together, near the middle, and joined to others. */
  function worth(b, s) {
    const W = WEIGHTS;
    let n = 0, r = 0, c = 0, middle = 0, joined = 0, alone = 0;
    const at = [];
    for (let i = 0; i < SIZE; i++) if (b[i] === s) { n++; r += i >> 3; c += i & 7; middle += MIDDLE[i]; at.push(i); }
    if (!n) return 0;
    r = Math.round(r / n);
    c = Math.round(c / n);
    let far = 0;
    for (const i of at) {
      far += Math.max(Math.abs((i >> 3) - r), Math.abs((i & 7) - c));
      let k = 0;
      for (const y of NEIGHBORS[i]) if (b[y] === s) k++;
      if (k) joined += Math.min(k, 3); else alone++;
    }
    const extra = Math.max(0, far - LEAST[n]) / n;
    return -W.spread * extra + (W.middle * middle + W.joined * joined - W.alone * alone) / n;
  }

  /** MinnieMax's scorer: what the position is worth to `player`. */
  function getStateScore(state, player, movesRemaining = 0) {
    if (state.w) return state.w === symbolOf(player) ? WIN + movesRemaining : 0;
    return worth(state.b, symbolOf(player));
  }

  /** The moves MinnieMax looks at: the most promising, the best first, which helps it see further. */
  function getMoves(state, player) {
    const s = symbolOf(player), t = symbolOf(other(player)), list = [];
    for (const move of allMoves(state, player)) {
      const b = after(state.b, move);
      if (isJoined(b, s)) return [move];
      list.push({ move, rank: worth(b, s) - worth(b, t) });
    }
    return list.sort((x, y) => y.rank - x.rank).slice(0, WEIGHTS.wide).map(({ move }) => move);
  }

  const outcome = (score) => (score >= WIN / 2 ? "win" : score <= -WIN / 2 ? "lose" : "even");

  /** The move that led to the last step of a game, or null: a new game, an edited board, or the turn handed over. */
  function lastMove(history) {
    const [before, now] = history.length > 1 ? history.slice(-2) : [];
    if (!before || before.player === now.player) return null;
    return allMoves(before.state, before.player).find((m) => after(before.state.b, m) === now.state.b) || null;
  }

  const count = (b, s) => b.split(s).length - 1;
  const isBoard = (b) => typeof b === "string" && /^[bw.]{64}$/.test(b) && count(b, "b") <= 12 && count(b, "w") <= 12;
  const isValid = (state) => !!state && isBoard(state.b) && ["", "b", "w"].includes(state.w);

  /** What's wrong with a board set up by hand: "" when nothing is, "many", "none" or "over". */
  function problemWith(b) {
    if (count(b, "b") > 12 || count(b, "w") > 12) return "many";
    if (!count(b, "b") || !count(b, "w")) return "none";
    return isJoined(b, "b") || isJoined(b, "w") ? "over" : "";
  }

  /** The game for a board set up by hand. With `player` to go, a side with no move has lost. */
  function stateFor(b, player) {
    const state = { b, w: "" };
    return player && !allMoves(state, player).length ? { b, w: symbolOf(other(player)) } : state;
  }

  const api = {
    WIN, WEIGHTS, NAMES, LINES, NEIGHBORS, other, symbolOf, initialState, isOver, countLines, allMoves, sameMove, isLegal, after, groupsOf, isJoined, winnerOf, getNextState, worth, getStateScore,
    getMoves, outcome, lastMove, isValid, problemWith, stateFor,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LinesOfAction = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
