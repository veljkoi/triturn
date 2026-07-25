import assert from "node:assert/strict";
import test from "node:test";
import { DemoUi } from "../../frontend/js/demoUi.js";
function element() {
  return {
    classList: {
      values: new Set(),
      toggle(name, enabled) { enabled ? this.values.add(name) : this.values.delete(name); },
      add(...names) { for (const name of names) this.values.add(name); },
      remove(...names) { for (const name of names) this.values.delete(name); }
    },
    addEventListener() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 20, height: 20 }; },
    dataset: {},
    style: {},
    textContent: "",
    innerHTML: ""
  };
}
function createDemo() {
  const selectButton = element(); const playPanel = element(); playPanel.dataset.panel = "play"; const demoPanel = element(); demoPanel.dataset.panel = "demo";
  const controls = element(); const notes = element(); const note = element();
  const elements = { controls, panels: [playPanel, demoPanel], info: element(), forwardA: element(), backA: element(), forwardB: element(), backB: element(), counterA: element(), counterB: element(), replayOnly: [], selectButton, returnPlay: element(), notes, note, pointer: element(), dirs: [] };
  const fields = new Map([1100, 1200, 1300, 1400, 1500].map((id) => [id, element()]));
  const playerPaints = [];
  const computerPaints = [];
  const board = { fields, reset() {}, setObstacles() {}, setPlayer(values) { playerPaints.push([...values]); }, setComputer(values) { computerPaints.push([...values]); }, setInteraction() {} };
  return { ui: new DemoUi({ board, elements }), selectButton, controls, notes, note, playerPaints, computerPaints };
}
test("history replay hides SELECT while tutorial shows it", () => {
  const { ui, selectButton, controls, notes } = createDemo();
  ui.startReplay({ obstacles: [], playerMoves: [], gameMoves: [], playerRawMoves: [], gameRawMoves: [], level: 1 });
  assert.equal(selectButton.classList.values.has("hidden"), true);
  assert.equal(controls.classList.values.has("is-replay"), true);
  assert.equal(notes.classList.values.has("is-visible"), false);
  ui.startDemo({ obstacles: [], moves: [], rawMoves: [], level: 1 });
  assert.equal(selectButton.classList.values.has("hidden"), false);
  assert.equal(controls.classList.values.has("is-replay"), false);
  assert.equal(notes.classList.values.has("is-visible"), true);
});

test("tutorial commits the initial SELECT step and restores it when rewound", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = { scrollX: 0, scrollY: 0, setTimeout(callback) { callback(); return 0; } };
  try {
    const { ui, selectButton, controls, note, playerPaints } = createDemo();
    const selection = [1100, 1200, 1300, 1400, 1500];
    ui.startDemo({ obstacles: [], moves: [selection, []], rawMoves: [selection, selection], level: 1 });
    await ui.step("a", 1);
    assert.equal(selectButton.classList.values.has("hidden"), true);
    assert.equal(controls.classList.values.has("is-selection-complete"), true);
    assert.deepEqual(playerPaints.slice(1, 6), selection.map((_, index) => selection.slice(0, index + 1)));
    assert.match(note.innerHTML, /Selection/);
    await ui.step("a", -1);
    assert.equal(selectButton.classList.values.has("hidden"), false);
    assert.equal(controls.classList.values.has("is-selection-complete"), false);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test("history replay paints the computer initial selection blue", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = { scrollX: 0, scrollY: 0, setTimeout(callback) { callback(); return 0; } };
  try {
    const { ui, playerPaints, computerPaints } = createDemo();
    const selection = [1100, 1200, 1300, 1400, 1500];
    ui.startReplay({ obstacles: [], playerMoves: [], gameMoves: [selection], playerRawMoves: [], gameRawMoves: [selection], level: 1 });
    await ui.step("b", 1);
    assert.deepEqual(computerPaints.slice(1, 6), selection.map((_, index) => selection.slice(0, index + 1)));
    assert.deepEqual(playerPaints, [[], []]);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
