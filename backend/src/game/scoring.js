import { calculatePoints, getMaxPoints, getStep } from "../../../shared/game/scoring.js";
export * from "../../../shared/game/scoring.js";

export function getPoints({ level, minMoves, userMoveCounter, step = getStep(level) }) {
  return calculatePoints({ level, minMoves, moves: userMoveCounter - 1, step });
}

export function isEnd(state) { return getPoints(state) <= 0; }

export function getQuitMoveCounter({ level, minMoves, step = getStep(level) }) {
  if (level > 8) return Math.ceil((6 * level) / (level - 5) + minMoves) + 1;
  return Math.ceil((3 * level) / step + minMoves) + 1;
}
