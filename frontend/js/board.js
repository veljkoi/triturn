const SVG_NS = 'http://www.w3.org/2000/svg';

export const COLORS = {
  table: '#EEEEEE',
  out: '#FFFFFF',
  obstacle: '#222222',
  player: '#880000',
  playerActive: '#FF0000',
  computer: '#000088',
  computerActive: '#0000FF',
  mixed: '#880088',
  suggest: '#FFFF99',
  blink: '#FFCC00'
};

export class Board {
  constructor(svg) {
    this.svg = svg;
    this.fields = new Map();
    this.obstacles = new Set();
    this.player = new Set();
    this.computer = new Set();
    this.selected = new Set();
    this.suggestions = new Set();
    this.blinking = new Set();
    this.activePlayer = 'a';
    this.onFieldClick = null;
    this.renderBase();
  }

  renderBase() {
    this.svg.textContent = '';
    this.fields.clear();

    for (let x = 1; x <= 12; x++) {
      for (let y = 1; y <= 5; y++) {
        for (const suffix of ['00', '01', '10', '11']) {
          const id = Number(`${x}${y}${suffix}`);
          const polygon = document.createElementNS(SVG_NS, 'polygon');
          polygon.setAttribute('id', String(id));
          polygon.setAttribute('class', 'field');
          polygon.setAttribute('points', pointsFor(x, y, suffix));
          polygon.setAttribute('stroke', '#222222');
          polygon.setAttribute('stroke-width', '0.3');
          polygon.addEventListener('click', () => this.onFieldClick?.(id));
          this.svg.append(polygon);
          this.fields.set(id, polygon);
        }
      }
    }

    this.paint();
  }

  reset() {
    this.obstacles.clear();
    this.player.clear();
    this.computer.clear();
    this.selected.clear();
    this.suggestions.clear();
    this.blinking.clear();
    this.activePlayer = 'a';
    this.paint();
  }

  setObstacles(values = []) {
    this.obstacles = new Set(values.map(Number));
    this.paint();
  }

  setPlayer(values = []) {
    this.player = new Set(values.map(Number));
    this.paint();
  }

  setComputer(values = []) {
    this.computer = new Set(values.map(Number));
    this.paint();
  }

  setSelected(values = []) {
    this.selected = new Set(values.map(Number));
    this.paint();
  }

  setSuggestions(values = []) {
    this.suggestions = new Set(values.map(Number));
    this.paint();
  }

  setBlinking(values = []) {
    this.blinking = new Set(values.map(Number));
    this.paint();
  }

  setInteraction({ selected = [], suggestions = [], player = 'a' } = {}) {
    this.selected = new Set(selected.map(Number));
    this.suggestions = new Set(suggestions.map(Number));
    this.activePlayer = player;
    this.paint();
  }

  togglePlayer(id, limit = 5) {
    if (this.obstacles.has(id)) {
      return false;
    }

    if (this.player.has(id)) {
      this.player.delete(id);
    } else if (this.player.size < limit) {
      this.player.add(id);
    } else {
      return false;
    }

    this.paint();
    return true;
  }

  paint() {
    for (const [id, polygon] of this.fields.entries()) {
      polygon.classList.toggle('is-obstacle', this.obstacles.has(id));
      polygon.classList.toggle('is-selected', this.selected.has(id));

      let fill = baseColor(id);

      if (this.obstacles.has(id)) {
        fill = COLORS.obstacle;
      } else if (this.blinking.has(id)) {
        fill = COLORS.blink;
      } else if (this.suggestions.has(id)) {
        fill = COLORS.suggest;
      } else if (this.selected.has(id)) {
        fill = this.activePlayer === 'b' ? COLORS.computerActive : COLORS.playerActive;
      } else if (this.player.has(id) && this.computer.has(id)) {
        fill = COLORS.mixed;
      } else if (this.player.has(id)) {
        fill = COLORS.player;
      } else if (this.computer.has(id)) {
        fill = COLORS.computer;
      }

      polygon.setAttribute('fill', fill);
    }
  }
}

function pointsFor(x, y, suffix) {
  const left = (x - 1) * 60;
  const right = left + 60;
  const centerX = left + 30;
  const centerY = 330 - y * 60;
  const top = centerY - 30;
  const bottom = centerY + 30;

  if (suffix === '00') return `${centerX},${centerY} ${left},${bottom} ${left},${top}`;
  if (suffix === '01') return `${centerX},${centerY} ${right},${bottom} ${right},${top}`;
  if (suffix === '10') return `${centerX},${centerY} ${left},${top} ${right},${top}`;
  return `${centerX},${centerY} ${left},${bottom} ${right},${bottom}`;
}

function baseColor(id) {
  return id < 3000 || id > 10900 ? COLORS.out : COLORS.table;
}
