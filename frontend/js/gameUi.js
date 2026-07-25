import { apiPost } from './api.js';
import { GameView } from './gameView.js';
import {
  applyMove,
  applyPreparedMove,
  findDestinationGroups,
  fullPlayerState,
  getSuggestionState,
  isInitialField,
  previewPoints
} from './gameRules.js';

const FIRST_MOVE_TIME = 60;
const MOVE_TIME = 30;
const COMPUTER_STEP_TIME = 600;
const PASS_DISPLAY_TIME = 500;

export class GameUi {
  constructor({ board, elements, onSaved, onMessage }) {
    this.board = board;
    this.elements = elements;
    this.onSaved = onSaved;
    this.onMessage = onMessage;
    this.view = new GameView(elements);
    this.timerId = null;
    this.operation = 0;
    this.resetState();

    this.board.onFieldClick = (id) => this.handleFieldClick(id);
    this.elements.playButton.addEventListener('click', () => this.start().catch((error) => this.handleError(error)));
    this.elements.submitButton.addEventListener('click', () => this.submitInitial().catch((error) => this.handleError(error)));
    this.elements.quitButton.addEventListener('click', () => this.quit().catch((error) => this.handleError(error)));
  }

  resetState() {
    this.phase = 'idle';
    this.playerPlaced = false;
    this.computerPlaced = false;
    this.selected = [];
    this.suggestions = emptySuggestions();
    this.states = {
      a: { active: [], passed: [] },
      b: { active: [], passed: [] }
    };
    this.obstacles = [];
    this.playerMoves = 0;
    this.computerMoves = 0;
    this.level = 0;
    this.minMoves = 0;
    this.step = 0;
    this.points = 0;
    this.maxPoints = 0;
    this.remaining = FIRST_MOVE_TIME;
    this.blinkTimers = [];
  }

  reset() {
    this.operation++;
    this.stopTimer();
    this.clearAmbiguousFlash();
    this.resetState();
    this.board.reset();
    this.view.reset();
    this.updateMeters();
  }

  async start() {
    const level = Number(this.elements.level.value);
    if (!level) {
      this.onMessage('Select a level first.');
      return;
    }

    const token = ++this.operation;
    this.stopTimer();
    const data = await apiPost('/api/game/start', {
      level,
      timezoneOffset: new Date().getTimezoneOffset()
    });
    if (token !== this.operation) return;

    this.resetState();
    this.operation = token;
    this.phase = 'initial';
    this.level = Number(data.level);
    this.minMoves = Number(data.minMoves || 0);
    this.step = Number(data.step || 0);
    this.maxPoints = Number(data.maxPoints || this.level * 3);
    this.points = this.maxPoints;
    this.obstacles = (data.obstacles || []).map(Number);
    this.board.reset();
    this.board.setObstacles(this.obstacles);
    this.setPanel('game');
    this.showControls({ select: true, quit: true, returnLink: false });
    this.showDir('start');
    this.elements.gameInfo.textContent = `Game - level ${this.level}`;
    this.updateMeters();
    this.startTimer(FIRST_MOVE_TIME);
  }

  async submitInitial() {
    if (this.phase !== 'initial') return;
    if (this.states.a.active.length !== 5) {
      this.onMessage('Exactly 5 triangles must be selected.');
      return;
    }

    this.playerPlaced = true;
    this.selected = [];
    this.board.setInteraction();
    this.showControls({ select: false, quit: true, returnLink: false });
    await this.requestComputerMove();
  }

  handleFieldClick(id) {
    if (this.phase === 'initial') {
      this.toggleInitial(id);
      return;
    }
    if (this.phase !== 'player') return;

    const value = Number(id);
    if (this.states.a.active.includes(value)) {
      const index = this.selected.indexOf(value);
      if (index === -1) this.selected.push(value);
      else this.selected.splice(index, 1);
      this.refreshSuggestions();
      return;
    }

    if (!this.suggestions.fields.includes(value)) return;
    const groups = findDestinationGroups(this.suggestions, value);
    if (groups.length !== 1) {
      this.flashAmbiguous(groups);
      return;
    }

    this.commitPlayerMove(groups[0]).catch((error) => this.handleError(error));
  }

  toggleInitial(id) {
    const value = Number(id);
    if (!isInitialField(value, 'a') || this.obstacles.includes(value)) return;
    const fields = this.states.a.active;
    const index = fields.indexOf(value);
    if (index !== -1) fields.splice(index, 1);
    else if (fields.length < 5) fields.push(value);
    else return;
    this.board.setPlayer(fields);
  }

  refreshSuggestions() {
    this.clearAmbiguousFlash();
    this.suggestions = this.selected.length
      ? getSuggestionState(this.selected, { obstacles: this.obstacles, active: this.states.a.active })
      : emptySuggestions();
    this.board.setInteraction({
      selected: this.selected,
      suggestions: this.suggestions.fields,
      player: 'a'
    });
  }

  async commitPlayerMove(destination) {
    if (this.phase !== 'player') return;
    const token = this.operation;
    this.clearAmbiguousFlash();
    this.phase = 'busy';
    this.stopTimer();
    const moving = [...this.selected];
    const previousPassed = this.states.a.passed.length;
    this.selected = [];
    this.suggestions = emptySuggestions();
    this.board.setInteraction();
    await this.board.animateTurn({ source: moving, destination, player: 'a' });
    if (token !== this.operation) return;
    this.states.a = applyMove(this.states.a, moving, destination, 'a');
    this.playerMoves++;
    this.points = previewPoints({
      level: this.level,
      minMoves: this.minMoves,
      moves: this.playerMoves,
      step: this.step
    });
    this.paintStates();
    this.updateMeters();

    if (this.states.a.passed.length > previousPassed) {
      const justPassed = this.states.a.passed.slice(previousPassed);
      this.board.setPlayer([...this.states.a.active, ...justPassed]);
      await wait(PASS_DISPLAY_TIME);
      if (token !== this.operation) return;
      this.paintStates();
    }

    if (this.states.a.passed.length >= 5 && this.states.b.passed.length >= 5) {
      await this.save(true);
      return;
    }
    await this.requestComputerMove();
  }

  async requestComputerMove(timedOut = false) {
    if (this.phase === 'ended') return;
    const token = this.operation;
    this.phase = 'computer';
    this.stopTimer();
    this.board.setInteraction();
    this.showDir('comp');
    this.setCounterActive('b');

    const result = await apiPost(timedOut ? '/api/game/timeout' : '/api/game/move', {
      player: fullPlayerState(this.states.a.active, this.states.a.passed)
    });
    if (token !== this.operation) return;

    if (!result.valid) {
      await this.finishByQuit(result.message || 'Game over.');
      return;
    }

    if (result.move === false) {
      if (this.states.b.passed.length >= 5) {
        await this.beginPlayerTurn();
      } else {
        await this.finishByQuit('An error occurred while making a new move. The game is over.');
      }
      return;
    }

    const wasPlaced = this.computerPlaced;
    await this.animateComputerMove(result.move || [], token);
    if (token !== this.operation) return;
    if (!wasPlaced) this.computerPlaced = true;
    else this.computerMoves++;
    this.updateMeters();

    if (this.states.a.passed.length >= 5) {
      await this.save(false);
      return;
    }
    await this.beginPlayerTurn();
  }

  async animateComputerMove(move, token = this.operation) {
    if (!Array.isArray(move) || move.length === 0) return;
    const before = this.states.b;

    if (!this.computerPlaced && before.active.length + before.passed.length === 0 && move.length === 5) {
      const preview = [];
      for (const field of move) {
        preview.push(Number(field));
        this.board.setComputer(preview);
        await wait(COMPUTER_STEP_TIME);
        if (token !== this.operation) return;
      }
    } else {
      const removed = [];
      for (const field of move.slice(0, -1)) {
        removed.push(Number(field));
        const suggestions = getSuggestionState(removed, {
          obstacles: this.obstacles,
          active: before.active
        });
        this.board.setInteraction({ selected: removed, suggestions: suggestions.fields, player: 'b' });
        await wait(COMPUTER_STEP_TIME);
        if (token !== this.operation) return;
      }
      const source = move.slice(0, -1).map(Number);
      const destinationField = Number(move[move.length - 1]);
      const suggestions = getSuggestionState(source, { obstacles: this.obstacles, active: before.active });
      const destination = findDestinationGroups(suggestions, destinationField)[0];
      this.board.setInteraction();
      if (destination) {
        const animated = await this.board.animateTurn({ source, destination, player: 'b' });
        if (!animated) await wait(COMPUTER_STEP_TIME);
      }
      if (token !== this.operation) return;
    }

    this.states.b = applyPreparedMove(before, move, 'b', { obstacles: this.obstacles });
    const justPassed = this.states.b.passed.slice(before.passed.length);
    this.paintStates();
    if (justPassed.length) {
      this.board.setComputer([...this.states.b.active, ...justPassed]);
      await wait(PASS_DISPLAY_TIME);
      if (token !== this.operation) return;
      this.paintStates();
    }
  }

  async beginPlayerTurn() {
    this.phase = this.playerPlaced ? 'player' : 'initial';
    this.selected = [];
    this.suggestions = emptySuggestions();
    this.board.setInteraction();
    this.showDir(this.playerPlaced ? 'move' : 'start');
    this.setCounterActive('a');
    this.startTimer(this.playerPlaced ? MOVE_TIME : FIRST_MOVE_TIME);
  }

  startTimer(seconds) {
    this.stopTimer();
    this.remaining = seconds;
    this.elements.timer.textContent = String(this.remaining);
    this.timerId = window.setInterval(() => {
      this.remaining = Math.max(0, this.remaining - 1);
      this.elements.timer.textContent = String(this.remaining);
      if (this.remaining === 0) this.handleTimeout().catch((error) => this.handleError(error));
    }, 1000);
  }

  async handleTimeout() {
    if (this.phase !== 'initial' && this.phase !== 'player') return;
    this.stopTimer();
    if (this.phase === 'initial' && !this.playerPlaced) {
      this.states.a.active = [];
      this.board.setPlayer([]);
    } else {
      this.playerMoves++;
      this.points = previewPoints({
        level: this.level,
        minMoves: this.minMoves,
        moves: this.playerMoves,
        step: this.step
      });
    }
    this.selected = [];
    this.suggestions = emptySuggestions();
    this.paintStates();
    this.updateMeters();
    await this.requestComputerMove(true);
  }

  stopTimer() {
    if (this.timerId) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  async save(validate) {
    if (this.phase === 'ended') return;
    this.phase = 'busy';
    this.stopTimer();
    const result = await apiPost('/api/game/save', {
      validate,
      player: fullPlayerState(this.states.a.active, this.states.a.passed)
    });
    if (!result.valid) {
      await this.finishByQuit(result.message || 'Game over.');
      return;
    }
    this.finish(result);
  }

  async quit() {
    if (this.phase === 'idle' || this.phase === 'ended' || this.phase === 'busy') return;
    this.operation++;
    this.phase = 'busy';
    this.stopTimer();
    const result = await apiPost('/api/game/quit');
    this.finish(result);
  }

  async finishByQuit(message) {
    let result = { points: 0, message };
    try {
      result = await apiPost('/api/game/quit');
    } catch {
      // Keep the supplied terminal message if the session is already gone.
    }
    this.finish({ ...result, message: message || result.message });
  }

  finish(result) {
    this.phase = 'ended';
    this.operation++;
    this.stopTimer();
    this.clearAmbiguousFlash();
    this.board.setInteraction();
    this.points = Number(result.points || 0);
    this.updateMeters();
    this.showDir('end', result.message || `GAME OVER - SCORE: ${this.points}/${this.maxPoints}`);
    this.showControls({ select: false, quit: false, returnLink: true });
    this.setCounterActive(null);
    this.view.markFinalScore();
    this.onSaved?.(result);
  }

  paintStates() {
    this.board.setPlayer(this.states.a.active);
    this.board.setComputer(this.states.b.active);
    this.board.setInteraction();
  }

  updateMeters() { this.view.updateMeters(this); }

  showControls(options) { this.view.showControls(options); }

  setCounterActive(player) { this.view.setCounterActive(player); }

  showDir(name, text = '') { this.view.showDirection(name, text); }

  setPanel(name) { this.view.showPanel(name); }

  flashAmbiguous(groups) {
    this.clearAmbiguousFlash();
    this.board.setBlinking(groups[0] || []);
    this.blinkTimers.push(window.setTimeout(() => {
      this.board.setBlinking(groups[1] || []);
    }, 300));
    this.blinkTimers.push(window.setTimeout(() => {
      this.board.setBlinking();
      this.blinkTimers = [];
    }, 600));
  }

  clearAmbiguousFlash() {
    for (const timer of this.blinkTimers) window.clearTimeout(timer);
    this.blinkTimers = [];
    this.board.setBlinking();
  }

  async handleError(error) {
    this.stopTimer();
    const message = error?.message || 'Unexpected error.';
    if (this.phase !== 'idle' && this.phase !== 'ended') {
      await this.finishByQuit(message);
    } else {
      this.onMessage(message);
    }
  }
}

function emptySuggestions() {
  return { groups: [], fields: [], ambiguous: [] };
}

function wait(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}
