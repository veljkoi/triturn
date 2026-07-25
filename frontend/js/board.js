import {
  fieldVertices,
  pointsAttribute,
  projectPoint,
  resolveTurnAxis,
  rotatePointAroundAxis
} from './turnAnimation.js';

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
    this.activeAnimation = null;
    this.activePlayer = 'a';
    this.onFieldClick = null;
    this.renderBase();
  }

  renderBase() {
    this.cancelAnimation();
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
    this.cancelAnimation();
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

  animateTurn({ source = [], destination = [], player = "a", duration = 450 } = {}) {
    this.cancelAnimation();
    const axis = resolveTurnAxis(source, destination);
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!axis || reducedMotion || duration <= 0) return Promise.resolve(false);

    const overlay = document.createElementNS(SVG_NS, "g");
    overlay.classList.add("turn-overlay");
    const color = player === "a" ? COLORS.playerActive : COLORS.computerActive;
    const items = source.map((field) => {
      const vertices = fieldVertices(field);
      const shadow = document.createElementNS(SVG_NS, "polygon");
      shadow.setAttribute("points", pointsAttribute(vertices));
      shadow.setAttribute("fill", "#000");
      shadow.setAttribute("opacity", "0");
      const face = document.createElementNS(SVG_NS, "polygon");
      face.setAttribute("points", pointsAttribute(vertices));
      face.setAttribute("fill", color);
      face.setAttribute("stroke", "#fff");
      face.setAttribute("stroke-width", "1");
      overlay.append(shadow, face);
      return { vertices, shadow, face };
    });
    if (!items.length) return Promise.resolve(false);

    this.svg.append(overlay);
    this.paintMovingSources(source, player);
    return new Promise((resolve) => {
      const animation = {
        frameId: null,
        settled: false,
        finish: (completed) => {
          if (animation.settled) return;
          animation.settled = true;
          if (animation.frameId !== null) window.cancelAnimationFrame(animation.frameId);
          overlay.remove();
          if (this.activeAnimation === animation) this.activeAnimation = null;
          this.paint();
          resolve(completed);
        }
      };
      this.activeAnimation = animation;
      const startedAt = performance.now();
      const frame = (now) => {
        if (this.activeAnimation !== animation) return;
        const progress = Math.min(1, (now - startedAt) / duration);
        const angle = Math.PI * easeInOut(progress);
        const height = Math.sin(angle);
        for (const item of items) {
          const rotated = item.vertices.map((point) => rotatePointAroundAxis(point, axis, angle));
          item.face.setAttribute("points", pointsAttribute(rotated.map(projectPoint)));
          item.face.setAttribute("fill", shadeColor(color, 0.82 + height * 0.18));
          item.shadow.setAttribute("opacity", String(height * 0.14));
        }
        if (progress >= 1) animation.finish(true);
        else animation.frameId = window.requestAnimationFrame(frame);
      };
      animation.frameId = window.requestAnimationFrame(frame);
    });
  }

  cancelAnimation() {
    this.activeAnimation?.finish(false);
  }

  paintMovingSources(source, player) {
    for (const id of new Set(source.map(Number))) {
      const polygon = this.fields.get(id);
      if (!polygon) continue;
      let fill = baseColor(id);
      if (this.obstacles.has(id)) fill = COLORS.obstacle;
      else if (player === "a" && this.computer.has(id)) fill = COLORS.computer;
      else if (player === "b" && this.player.has(id)) fill = COLORS.player;
      polygon.setAttribute("fill", fill);
    }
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

function easeInOut(value) {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function shadeColor(color, factor) {
  const value = Number.parseInt(color.slice(1), 16);
  const channels = [value >> 16, (value >> 8) & 255, value & 255]
    .map((channel) => Math.round(channel * factor).toString(16).padStart(2, '0'));
  return "#" + channels.join("");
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
