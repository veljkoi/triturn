import { applyPreparedMove, findDestinationGroups, fullPlayerState, getSuggestionState, isPassedField } from './gameRules.js';
import { setPanel } from './ui.js';

const TUTORIAL_MESSAGES = [
  '<strong>Selection</strong>: Pick 5 triangles from the white section on the left, then click SELECT. You have 60 seconds.',
  '<strong>Goal</strong>: Move all 5 triangles to the white section on the right while avoiding black obstacles.',
  '<strong>Moving</strong>: Click a red triangle to select it for moving.',
  'Yellow triangles show where the selected triangle or shape can legally be turned.',
  'You can move 1, 2, 3, 4 or 5 edge-connected triangles at once, using one move.',
  'Use as few moves as possible. You have 30 seconds for each move.',
  '<strong>Computer</strong>: Blue triangles move in the opposite direction.',
  '<strong>Points</strong>: Higher levels and fewer moves score more points.',
  '<strong>Registered players</strong> can replay games and appear in the standings.'
];

export class DemoUi {
  constructor({ board, elements, onReturn }) {
    this.board = board;
    this.elements = elements;
    this.onReturn = onReturn;
    this.demo = null;
    this.blocked = false;
    this.cursor = { a: -1, b: -1 };
    this.state = emptyState();

    this.elements.forwardA.addEventListener('click', () => this.step('a', 1));
    this.elements.backA.addEventListener('click', () => this.step('a', -1));
    // Blue moves travel in the opposite board direction: << advances and >> rewinds.
    this.elements.backB.addEventListener('click', () => this.step('b', 1));
    this.elements.forwardB.addEventListener('click', () => this.step('b', -1));
    this.elements.returnPlay.addEventListener('click', (event) => {
      event.preventDefault();
      this.onReturn?.();
    });
  }

  startDemo(demo) {
    this.demo = {
      obstacles: demo.obstacles || [],
      moves: { a: demo.moves || [], b: [] },
      rawMoves: { a: demo.rawMoves || demo.raw_moves || [], b: [] },
      label: `Demo - level ${demo.level}`,
      level: Number(demo.level),
      replay: false
    };
    this.start(false);
  }

  startReplay(replay) {
    this.demo = {
      obstacles: replay.obstacles || [],
      moves: { a: replay.playerMoves || [], b: replay.gameMoves || [] },
      rawMoves: { a: replay.playerRawMoves || [], b: replay.gameRawMoves || [] },
      label: `${replay.startTime}  level ${replay.level}  points ${replay.points}/${replay.maxPoints}`,
      level: Number(replay.level),
      replay: true
    };
    this.start(true);
  }

  start(showB) {
    this.blocked = false;
    this.cursor = { a: -1, b: -1 };
    this.state = emptyState();
    this.board.reset();
    this.board.setObstacles(this.demo.obstacles);
    this.elements.info.textContent = this.demo.label;
    this.elements.counterA.textContent = '0';
    this.elements.counterB.textContent = '0';
    for (const node of this.elements.replayOnly) node.classList.toggle('hidden', !showB);
    this.updateSelectButton();
    this.elements.controls?.classList.toggle('is-replay', showB);
    for (const node of this.elements.dirs || []) node.classList.remove('is-visible');
    this.elements.pointer?.classList.toggle('hidden', showB);
    this.elements.notes?.classList.toggle('is-visible', !showB);
    if (this.elements.note) {
      this.elements.note.innerHTML = showB
        ? ''
        : 'Click the arrow buttons to step through the demo. The board demonstrates each rule.';
      this.elements.note.classList.toggle('hidden', showB);
    }
    this.paint();
    this.setPanel('demo');
  }

  async step(player, direction) {
    if (!this.demo || this.blocked) return;
    const moves = this.demo.moves[player] || [];
    const nextCursor = this.cursor[player] + direction;
    if (nextCursor < -1 || nextCursor >= moves.length) return;

    this.blocked = true;
    try {
      this.cursor[player] = nextCursor;
      if (direction > 0) {
        await this.animateMove(player, moves[nextCursor]);
        const raw = this.demo.rawMoves[player]?.[nextCursor];
        this.state[player] = Array.isArray(raw)
          ? stateFromRaw(raw, player)
          : applyPreparedMove(this.state[player], moves[nextCursor], player, { obstacles: this.demo.obstacles });
      } else {
        const raw = nextCursor >= 0 ? this.demo.rawMoves[player]?.[nextCursor] : [];
        const target = stateFromRaw(raw || [], player);
        const currentFields = fullPlayerState(this.state[player].active, this.state[player].passed);
        const targetFields = fullPlayerState(target.active, target.passed);
        const source = subtractMultiset(currentFields, targetFields);
        const destination = subtractMultiset(targetFields, currentFields);
        if (source.length && destination.length) {
          await this.board.animateTurn({ source, destination, player });
        }
        this.state[player] = target;
      }
      this.paint();
      this.updateCounter(player);
      this.updateTutorialNote();
      this.updateSelectButton();
    } catch (error) {
      // Raw replay states are authoritative; a malformed prepared move simply remains on its last valid state.
    } finally {
      this.hidePointer();
      this.blocked = false;
    }
  }

  async animateMove(player, move) {
    if (!Array.isArray(move)) return;
    const state = this.state[player];
    const isInitialSelection = state.active.length + state.passed.length === 0 && move.length === 5;
    const selected = [];

    if (isInitialSelection) {
      for (const field of move) {
        selected.push(Number(field));
        this.showPointer(field);
        if (player === 'b') this.board.setComputer(selected);
        else this.board.setPlayer(selected);
        await wait(this.demo.replay ? 300 : 400);
      }
      if (!this.demo.replay && this.elements.selectButton) {
        this.showPointerAtElement(this.elements.selectButton);
        this.elements.selectButton.classList.add('is-demo-click');
        await wait(500);
        this.elements.selectButton.classList.remove('is-demo-click');
      }
      this.board.setInteraction();
      return;
    }

    for (const field of move.slice(0, -1)) {
      selected.push(Number(field));
      this.showPointer(field);
      const suggestions = getSuggestionState(selected, {
        obstacles: this.demo.obstacles,
        active: state.active
      });
      this.board.setInteraction({ selected, suggestions: suggestions.fields, player });
      await wait(this.demo.replay ? 300 : 400);
    }

    if (move.length) {
      const destinationField = Number(move[move.length - 1]);
      const suggestions = getSuggestionState(selected, {
        obstacles: this.demo.obstacles,
        active: state.active
      });
      this.showPointer(destinationField);
      this.board.setInteraction({ selected, suggestions: suggestions.fields, player });
      await wait(this.demo.replay ? 300 : 400);
      const destination = findDestinationGroups(suggestions, destinationField)[0];
      this.board.setInteraction();
      if (destination) await this.board.animateTurn({ source: selected, destination, player });
    }

    this.board.setInteraction();
  }

  paint() {
    this.board.setPlayer(this.state.a.active);
    this.board.setComputer(this.state.b.active);
    this.board.setInteraction();
  }

  updateCounter(player) {
    const counter = player === 'a' ? this.elements.counterA : this.elements.counterB;
    counter.textContent = String(Math.max(0, this.cursor[player]));
  }

  updateTutorialNote() {
    if (this.demo.replay || !this.elements.note) return;
    const cursor = this.cursor.a;
    if (cursor === -1) {
      this.elements.note.innerHTML = 'Click the arrow buttons to step through the demo. The board demonstrates each rule.';
    } else if (cursor === (this.demo.moves.a.length - 1)) {
      const points = this.demo.level * 3;
      this.elements.note.textContent = `GAME OVER - SCORE: ${points}/${points}`;
    } else {
      this.elements.note.innerHTML = TUTORIAL_MESSAGES[cursor] || '';
    }
  }

  showPointer(field) {
    const polygon = this.board.fields.get(Number(field));
    this.showPointerAtElement(polygon);
  }

  showPointerAtElement(element) {
    const pointer = this.elements.pointer;
    if (!pointer || !element || this.demo.replay) return;
    const bounds = element.getBoundingClientRect();
    pointer.classList.remove('hidden');
    pointer.style.display = 'block';
    pointer.style.left = `${window.scrollX + bounds.left + bounds.width / 2}px`;
    pointer.style.top = `${window.scrollY + bounds.top + bounds.height / 2}px`;
  }

  hidePointer() {
    if (this.elements.pointer) {
      this.elements.pointer.classList.add('hidden');
      this.elements.pointer.style.display = 'none';
    }
  }

  updateSelectButton() {
    if (!this.elements.selectButton || !this.demo) return;
    const visible = !this.demo.replay && this.cursor.a < 0;
    this.elements.selectButton.classList.toggle('hidden', !visible);
    this.elements.controls?.classList.toggle('is-selection-complete', !this.demo.replay && !visible);
  }

  setPanel(name) { setPanel(this.elements.panels, name); }
}

function emptyState() {
  return {
    a: { active: [], passed: [] },
    b: { active: [], passed: [] }
  };
}

function stateFromRaw(raw, player) {
  const active = [];
  const passed = [];
  for (const field of (raw || []).map(Number)) {
    if (isPassedField(field, player)) passed.push(field);
    else active.push(field);
  }
  return { active, passed };
}

function subtractMultiset(left, right) {
  const remaining = new Map();
  for (const value of right.map(Number)) remaining.set(value, (remaining.get(value) || 0) + 1);
  return left.map(Number).filter((value) => {
    const count = remaining.get(value) || 0;
    if (!count) return true;
    remaining.set(value, count - 1);
    return false;
  });
}

function wait(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}
