export const TIME_SELECTION_SECONDS = 60;
export const TIME_MOVE_SECONDS = 30;
export const TIME_TOLERANCE_SECONDS = 5;

export function getStep(level) {
  if (level > 4) return 2;
  if (level > 2) return 1.5;
  if (level === 2) return 1;
  return 0.5;
}

export const getMaxPoints = (level) => 3 * level;
export const getPointDecay = (level, step = getStep(level)) => level > 8 ? level / 2 - 2.5 : step;

export function calculatePoints({ level, minMoves, moves, step = getStep(level) }) {
  return Math.max(0, Math.round(getMaxPoints(level) - Math.max(0, moves - minMoves) * getPointDecay(level, step)));
}
