const L = window.LinesOfAction;
const STORAGE_KEY = "lines-of-action", FLIP_KEY = "lines-of-action-flipped";
const COLOR = { b: "black", w: "white" };
const NEXT = { ".": "b", b: "w", w: "." };

const $ = (id) => document.getElementById(id);
const boardEl = $("board"), statusEl = $("status"), hintEl = $("hint"), groupsEl = $("groups");
const flipEl = $("flip"), undoEl = $("undo"), turnEl = $("switch-turn"), editEl = $("edit"), clearEl = $("clear");

let scores = null;   // every move with its score, best first, for the board shown
let picked = -1;     // the square of the piece being moved
let cells = [];
let flipped = false; // is the board turned around, for someone sitting on the other side?

const current = (minnie) => {
  const { state, player } = minnie.getState();
  return { state, player: player === 2 ? 2 : 1 };
};
/** What the board shows: the game, or the board being edited. */
const shown = (minnie) => (minnie.editing ? { state: L.stateFor(minnie.editing.state.b), player: minnie.editing.player } : current(minnie));

/** Is the board being edited still the way it was? Then Done just goes back to the game, even one that's over. */
const asItWas = (minnie) => JSON.stringify(minnie.editing.state) === JSON.stringify(current(minnie).state);
/** Is this one of the steps already played? MinnieMax asks for its moves to count how often a position has come up, so it needs all of them. */
const isPast = (minnie, state) => minnie.history.some((step, i) => step.state === state && i < minnie.history.length - 1);

const nameOf = (i) => `${"abcdefgh"[i & 7]}${8 - (i >> 3)}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The squares in the order they're on the screen. */
const inOrder = () => (flipped ? cells.slice().reverse() : cells);
function turnAround(way) {
  flipped = way;
  boardEl.append(...inOrder());
}
// Arrow keys go to the next place that can be used, and the keyboard keeps its place when one turns off.
const keys = Playset.grid.keys(boardEl, { cells: () => inOrder(), cols: 8 });

/* ---------- drawing ---------- */

function buildBoard() {
  cells = Array.from({ length: 64 }, (_, i) => {
    const el = document.createElement("button");
    el.type = "button";
    el.dataset.i = i;
    el.innerHTML = '<span class="stone"></span>';
    return el;
  });
}

function render(minnie) {
  const { state, player } = shown(minnie), editing = !!minnie.editing;
  const drawn = !editing && minnie.isDrawByRepetition(); // the same position came up a third time
  const over = !editing && (L.isOver(state) || drawn), aiTurn = minnie.isAiTurn(); // MinnieMax is choosing its own move
  const moves = editing || over || aiTurn ? [] : L.allMoves(state, player);
  const best = moves.length && scores ? scores[0].move : null;
  const targets = new Set(moves.filter((m) => m.from === picked).map((m) => m.to)), movable = new Set(moves.map((m) => m.from));
  const last = editing || picked >= 0 ? null : L.lastMove(minnie.history);

  cells.forEach((el, i) => {
    const piece = state.b[i], from = !!best && best.from === i, to = !!best && best.to === i;
    let stone = "stone";
    if (piece !== ".") stone += ` ${COLOR[piece]}${from || to ? " is-suggested" : ""}`;
    else if (to) stone += ` ${COLOR[L.symbolOf(player)]} faint is-suggested`;
    el.firstChild.className = stone;
    el.firstChild.hidden = piece === "." && !to;
    const target = targets.has(i), isLast = !!last && (last.from === i || last.to === i);
    el.className = `ps-plain square${((i >> 3) + i) & 1 ? " shade" : ""}${isLast ? " last" : ""}${i === picked ? " is-picked" : ""}${target ? " target" : ""}`;
    el.disabled = !(editing || target || movable.has(i));
    let label = `${nameOf(i)}: ${piece === "." ? "empty" : COLOR[piece]}`;
    if (editing) label += ", tap to change";
    else if (target) label += piece === "." ? ", move here" : ", take this piece";
    if (from) label += ", best move: this piece";
    if (to) label += ", best move: to here";
    if (isLast) label += last.to === i ? ", last move: to here" : ", last move: from here";
    el.setAttribute("aria-label", label);
  });
  boardEl.classList.toggle("editing", editing);
  groupsEl.textContent = ["b", "w"].map((s) => `${L.NAMES[s]}: ${plural(state.b.split(s).length - 1, "piece")} in ${plural(L.groupsOf(state.b, s).length, "group")}`).join(" · ");

  const s = L.symbolOf(player);
  statusEl.classList.toggle("is-over", over);
  if (drawn) statusEl.textContent = "A draw: the same position came up three times.";
  else if (over) statusEl.textContent = `${L.NAMES[state.w]} wins!`;
  else statusEl.innerHTML = `<span class="ps-dot dot-${COLOR[s]}"></span>${L.NAMES[s]} to move`;
  hintEl.textContent = hintText(minnie, state, player, { over, drawn, aiTurn });
  undoEl.disabled = !minnie.canUndo();
  turnEl.textContent = `${L.NAMES[L.symbolOf(L.other(player))]}'s turn instead`;
  turnEl.disabled = aiTurn || over;
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = editing ? !asItWas(minnie) && !!L.problemWith(state.b) : aiTurn;
  editEl.classList.toggle("ps-btn--primary", editing);
  clearEl.hidden = !editing;
  keys.keep();
}

function hintText(minnie, state, player, { over, drawn, aiTurn }) {
  const me = L.NAMES[L.symbolOf(player)], them = L.NAMES[L.symbolOf(L.other(player))];
  if (minnie.editing) {
    const wrong = !asItWas(minnie) && L.problemWith(state.b);
    if (wrong === "many") return "Each side has at most 12 pieces.";
    if (wrong === "none") return "Each side needs at least one piece.";
    if (wrong === "over") return "One side is all in one group, so that game would be over.";
    return "Tap a square to change it: black, white, empty. Tap Done when the board matches yours.";
  }
  if (drawn) return "Undo a move, edit the board or start a new game.";
  if (over) return L.isJoined(state.b, state.w) ? "All its pieces are in one group." : "The other side has no move left.";
  if (aiTurn) return `MinnieMax is choosing ${me}'s move…`;
  if (picked >= 0) return "Tap where to move it, or another piece.";
  if (!minnie.shouldShowBestMove()) return "Your move: tap a piece to see where it can go.";
  if (!scores) return "Thinking…";
  const { move, depth } = scores[0], what = `${nameOf(move.from)} to ${nameOf(move.to)}${state.b[move.to] === "." ? "" : ", taking a piece"}`;
  // MinnieMax isn't shown every move, so a win further off than this one is only likely.
  const { outcome, moves } = MinnieMax.readScore(scores[0], L.WIN), mine = Math.ceil(moves / 2);
  if (outcome === "win") return moves === 1 ? `Best move: ${what}. That wins!` : `Best move: ${what}. ${me} should win ${mine === 1 ? "from here" : `in ${mine} moves`}.`;
  if (outcome === "lose") return `Best try: ${what}. ${them} should win from here.`;
  return `Best move, looking ${plural(depth, "move")} ahead: ${what}.`;
}

/* ---------- showing a move happen ---------- */

/** How many times normal speed to play: the switch in the header (speed.js, shared by all the apps). */
const rate = () => window.AnimationSpeed?.rate() ?? 1;
let seen = null; // the last step drawn, so only a new move is animated
let moving = []; // the animations running now

function run(el, frames, options) {
  const a = el.animate(frames, { fill: "backwards", ...options });
  a.playbackRate = rate();
  moving.push(a);
  return a;
}

/** Stop what's playing: the board is up to date already, so it's just drawn as it is. */
function stopMoving() {
  moving.forEach((a) => a.cancel());
  moving = [];
  boardEl.querySelectorAll(".ghost").forEach((el) => el.remove());
}

/** Show the last move: the piece slides along its line, and one it takes goes as it lands. */
function animate(minnie, before) {
  const move = L.lastMove(minnie.history);
  if (!move) return; // the board was edited, or the turn handed over
  const from = cells[move.from], to = cells[move.to], time = 380;
  run(to.firstChild, [
    { transform: `translate(${from.offsetLeft - to.offsetLeft}px, ${from.offsetTop - to.offsetTop}px)`, zIndex: 2, position: "relative" },
    { transform: "none", zIndex: 2, position: "relative" },
  ], { duration: time, easing: "ease-in-out" });
  const taken = before.state.b[move.to];
  if (taken !== ".") {
    const ghost = document.createElement("span");
    ghost.className = "square ghost";
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.cssText = `background: none; left: ${to.offsetLeft}px; top: ${to.offsetTop}px`;
    ghost.innerHTML = `<span class="stone ${COLOR[taken]}"></span>`;
    boardEl.append(ghost);
    const gone = run(ghost, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.6)" }], { delay: time - 130, duration: 240, easing: "ease-in", fill: "both" });
    gone.onfinish = gone.oncancel = () => ghost.remove();
  }
  minnie.minMoveTime = (time + 420) / rate(); // MinnieMax's next move waits for this one to play out
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  picked = -1;
  render(minnie);
  minnie.getSuggestions().then((moves) => {
    if (!moves) return; // nothing to show, or the board has changed since
    scores = moves;
    render(minnie);
  });
}

/** Something changed: draw it, think about it, and show how it happened if it's a new step. */
function changed(minnie) {
  const { history } = minnie, now = history[history.length - 1], before = history[history.length - 2];
  const isNew = !!before && before === seen && now !== seen;
  if (now !== seen) stopMoving();
  seen = now;
  think(minnie);
  if (isNew && !matchMedia("(prefers-reduced-motion: reduce)").matches) animate(minnie, before);
}

/* ---------- moves and tools ---------- */

function play(minnie, move) {
  if (minnie.editing || minnie.isAiTurn() || minnie.isDrawByRepetition()) return false;
  const { state, player } = current(minnie);
  if (!L.isLegal(state, player, move)) return false;
  const next = L.getNextState(state, player, move);
  minnie.pushState(next.state, next.player); // onChange thinks about the new board
  return true;
}

function tap(minnie, i) {
  if (minnie.editing) {
    const { b } = minnie.editing.state;
    minnie.editing.state.b = b.slice(0, i) + NEXT[b[i]] + b.slice(i + 1);
    return render(minnie);
  }
  if (picked >= 0 && play(minnie, { from: picked, to: i })) return;
  const { state, player } = current(minnie);
  picked = picked !== i && state.b[i] === L.symbolOf(player) ? i : -1;
  render(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { state: { b }, player } = minnie.editing;
  if (!L.problemWith(b)) minnie.stopEditing(L.stateFor(b, player));
  else if (asItWas(minnie)) minnie.cancelEditing();
}

buildBoard();
turnAround(Playset.store.read(FLIP_KEY, false) === true);

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  initialState: L.initialState(),
  getMoves: ({ minnie, state, player }) => (isPast(minnie, state) ? L.allMoves : L.getMoves)(state, player),
  getNextState: ({ state, player, move }) => L.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => L.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => L.isOver(state),
  getStateKey: ({ state, player }) => state.b + player,
  isValidState: ({ state }) => L.isValid(state),
  onChange: ({ minnie }) => changed(minnie),
  onReady: ({ minnie }) => {
    seen = minnie.getState();
    boardEl.addEventListener("click", (e) => {
      const el = e.target.closest("button.square");
      if (el) tap(minnie, +el.dataset.i);
    });
    flipEl.addEventListener("click", () => {
      stopMoving();
      turnAround(!flipped);
      Playset.store.write(FLIP_KEY, flipped);
      render(minnie);
    });
    undoEl.addEventListener("click", () => minnie.undo());
    turnEl.addEventListener("click", () => minnie.switchTurn());
    editEl.addEventListener("click", () => {
      stopMoving();
      if (minnie.editing) return stopEditing(minnie);
      picked = -1;
      minnie.startEditing();
    });
    clearEl.addEventListener("click", () => {
      if (!minnie.editing) return;
      minnie.editing.state.b = ".".repeat(64);
      render(minnie);
    });
    window.LoaApp = {
      minnie, play,
      get scores() { return scores; },
      get editing() { return !!minnie.editing; },
    };
  },
});
