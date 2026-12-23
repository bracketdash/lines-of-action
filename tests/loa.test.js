"use strict";
/* Node tests for loa.js, the Lines of Action rules: npm test. */
const G = require("../loa.js");
const { check, eq, section, done } = require("./check.js").suite();

const seeded = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const at = (name) => (8 - name[1]) * 8 + "abcdefgh".indexOf(name[0]);
const name = (i) => "abcdefgh"[i & 7] + (8 - (i >> 3));
/** A board from the names of its squares. */
const board = (black, white) => {
  const b = Array(64).fill(".");
  for (const x of black.split(" ")) b[at(x)] = "b";
  for (const x of white.split(" ")) b[at(x)] = "w";
  return G.stateFor(b.join(""));
};
const from = (state, player, square) => G.allMoves(state, player).filter((m) => m.from === at(square)).map((m) => name(m.to)).sort().join(" ");

/** The move rule again, the slow and plain way, on rows and columns. */
function plainMoves(b, s) {
  const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8, get = (r, c) => b[r * 8 + c], out = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (get(r, c) !== s) continue;
    for (const [x, y] of [[0, 1], [1, 0], [1, 1], [1, -1], [0, -1], [-1, 0], [-1, -1], [-1, 1]]) {
      let n = 1;
      for (const way of [1, -1]) for (let k = way; inside(r + k * x, c + k * y); k += way) if (get(r + k * x, c + k * y) !== ".") n++;
      if (!inside(r + n * x, c + n * y) || get(r + n * x, c + n * y) === s) continue;
      if (Array.from({ length: n - 1 }, (_, k) => get(r + (k + 1) * x, c + (k + 1) * y)).every((p) => p === "." || p === s)) out.push(`${r * 8 + c},${(r + n * x) * 8 + c + n * y}`);
    }
  }
  return out.sort().join(" ");
}

section("Moving", () => {
  eq("the start", [G.allMoves(G.initialState(), 1).length, G.initialState().b.split("b").length - 1, G.initialState().b.split("w").length - 1], [36, 12, 12]);
  eq("b8 at the start", from(G.initialState(), 1, "b8"), "b6 d6 h8");
  const state = board("d4 d6 a1", "f4 h8 b2");
  eq("as far as there are pieces on the line, and not over theirs", from(state, 1, "d4"), "b4 c5 d2 e3 f4 h8");
  check("it can take a piece", G.after(state.b, { from: at("d4"), to: at("f4") }).split("w").length === 3);
});

section("Winning", () => {
  check("corners count", G.isJoined(board("a1 b2 c3", "h8").b, "b"));
  check("a gap doesn't", !G.isJoined(board("a1 b2 d4", "h8").b, "b"));
  check("one piece is a group", G.isJoined(board("a1 b2 d4", "h8").b, "w"));
  eq("joining up wins", G.getNextState(board("a1 b2 d4", "h8 h1 a8"), 1, { from: at("d4"), to: at("c3") }).state.w, "b");
  const both = board("a1 b2 e5", "e4 h8 h7");
  eq("when both are joined, it's whoever moved", [G.winnerOf(board("a1 b2", "h8 h7").b, 1), G.winnerOf(board("a1 b2", "h8 h7").b, 2), G.winnerOf(both.b, 1)], ["b", "w", ""]);
  eq("groups", G.groupsOf(board("a1 b2 d4 e4 h8", "a8").b, "b").map((x) => x.length).sort(), [1, 2, 2]);
});

section("Random games", () => {
  const rng = seeded(5), bad = { moves: 0, joined: 0, last: 0, shown: 0, valid: 0, missed: 0 };
  let steps = 0, ends = 0;
  for (let g = 0; g < 60; g++) {
    let state = G.initialState(), player = 1;
    for (let k = 0; k < 90 && !state.w; k++) {
      const all = G.allMoves(state, player), shown = G.getMoves(state, player), s = G.symbolOf(player);
      if (all.map((m) => `${m.from},${m.to}`).sort().join(" ") !== plainMoves(state.b, s)) bad.moves++;
      if (!shown.length || shown.some((m) => !all.some((x) => G.sameMove(x, m)))) bad.shown++;
      if (all.some((m) => G.isJoined(G.after(state.b, m), s)) && G.getNextState(state, player, shown[0]).state.w !== s) bad.missed++;
      const move = pick(rng() < 0.6 ? shown.slice(0, 6) : all, rng), before = { state, player }, now = G.getNextState(state, player, move);
      if (!G.sameMove(G.lastMove([before, now]), move)) bad.last++;
      ({ state, player } = now);
      steps++;
      if (!G.isValid(JSON.parse(JSON.stringify(state)))) bad.valid++;
      for (const x of "bw") if (G.isJoined(state.b, x) !== (G.groupsOf(state.b, x).length === 1)) bad.joined++;
    }
    if (state.w) ends++;
  }
  check(`played enough (${steps} moves, ${ends} finished)`, steps > 1200 && ends > 30);
  eq("every move matches a plain second version of the rules, and a win is always shown", bad, { moves: 0, joined: 0, last: 0, shown: 0, valid: 0, missed: 0 });
});

section("Boards set by hand, and saves", () => {
  eq("nonsense isn't valid", [null, {}, { b: "b", w: "" }, { b: "b".repeat(64), w: "" }, { ...G.initialState(), w: "x" }].map(G.isValid), Array(5).fill(false));
  eq("what's wrong", ["b".repeat(13) + ".".repeat(51), "b" + ".".repeat(63), board("a1 b2", "h8 a8").b, G.initialState().b].map(G.problemWith), ["many", "none", "over", ""]);
});

section("Boards set up by hand", () => {
  const b = "bw....wbww....ww................................w..........ww...";
  eq("a side with no move has lost", [G.problemWith(b), G.stateFor(b, 1).w, G.stateFor(b, 2).w, G.stateFor(b).w], ["", "w", "", ""]);
});

/* ---------- MinnieMax on its own: the app's search, with no page ---------- */
const MinnieMax = require("minnie-max");
const timer = global.setTimeout;
global.setTimeout = (fn, ms, ...args) => (ms ? timer(fn, ms, ...args) : setImmediate(fn, ...args));
const search = (state, player, movesAhead) =>
  new MinnieMax({
    getMoves: (a) => G.getMoves(a.state, a.player),
    getNextState: (a) => G.getNextState(a.state, a.player, a.move),
    getStateScore: (a) => G.getStateScore(a.state, a.player, a.movesRemaining),
    isGameOver: (a) => G.isOver(a.state),
    getStateKey: (a) => a.state.b + a.player,
    maxMovesAhead: movesAhead, efforts: { medium: Infinity },
  }).getScoredMoves(state, player);

/** The value of a position, trying everything it's shown. */
function plain(state, player, me, depth) {
  if (G.isOver(state) || depth === 0) return G.getStateScore(state, me, depth) - G.getStateScore(state, G.other(me), depth);
  const values = G.getMoves(state, player).map((m) => G.getNextState(state, player, m)).map((s) => plain(s.state, s.player, me, depth - 1));
  return player === me ? Math.max(...values) : Math.min(...values);
}

section("MinnieMax", async () => {
  const rng = seeded(4);
  let wrong = 0, tried = 0;
  for (let g = 0; g < 16; g++) {
    let state = G.initialState(), player = 1;
    for (let k = 0; k < 4 + g && !state.w; k++) ({ state, player } = G.getNextState(state, player, pick(G.getMoves(state, player), rng)));
    if (state.w) continue;
    tried++;
    const mine = (await search(state, player, 2))[0].score, real = plain(state, player, player, 2);
    if (G.outcome(real) === "even" ? Math.abs(mine - real) > 1e-6 : G.outcome(mine) !== G.outcome(real)) wrong++;
  }
  check("played enough", tried > 8);
  eq(`scores ${tried} boards as a plain search does`, wrong, 0);
}).then(() => done());
