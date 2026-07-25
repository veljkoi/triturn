import { isOuterField, lookupDestinations } from '../../shared/game/geometry.js';
import { calculatePoints } from '../../shared/game/scoring.js';

export function isInitialField(field, player = 'a') {
  return isOuterField(field, player);
}

export function getSuggestionState(selected, { obstacles = [], active = [] } = {}) {
  const removed = [...new Set(selected.map(Number))].sort(compareNumbers);
  const map = lookupDestinations(removed);
  const blocked = new Set([...removed, ...obstacles.map(Number), ...active.map(Number)]);
  const groups = Array.isArray(map)
    ? map.map((group) => group.map(Number)).filter((group) => group.length && group.every((field) => !blocked.has(field)))
    : [];
  const counts = new Map();
  for (const group of groups) for (const field of group) counts.set(field, (counts.get(field) || 0) + 1);
  return {
    groups,
    fields: [...counts.keys()],
    ambiguous: [...counts].filter(([, count]) => count > 1).map(([field]) => field)
  };
}

export function findDestinationGroups(suggestions, field) {
  const value = Number(field);
  return suggestions.groups.filter((group) => group.includes(value));
}

export function applyMove({ active = [], passed = [] }, removed, destination, player) {
  const removedSet = new Set(removed.map(Number));
  const nextActive = active.map(Number).filter((field) => !removedSet.has(field));
  const nextPassed = passed.map(Number);
  for (const field of destination.map(Number)) {
    if (isPassedField(field, player)) nextPassed.push(field);
    else nextActive.push(field);
  }
  return { active: nextActive, passed: nextPassed };
}

export function applyPreparedMove(state, move, player, options = {}) {
  if (!Array.isArray(move) || move.length === 0) return state;
  if (state.active.length + state.passed.length === 0 && move.length === 5) {
    return applyMove(state, [], move, player);
  }
  const removed = move.slice(0, -1).map(Number);
  const clicked = Number(move[move.length - 1]);
  const suggestions = getSuggestionState(removed, { obstacles: options.obstacles || [], active: state.active });
  const groups = findDestinationGroups(suggestions, clicked);
  if (groups.length !== 1) throw new Error('The prepared move does not identify one legal destination.');
  return applyMove(state, removed, groups[0], player);
}

export function fullPlayerState(active, passed) {
  return [...active.map(Number), ...passed.map(Number)];
}

export function previewPoints({ level, minMoves, moves, step }) {
  return calculatePoints({ level: Number(level), minMoves: Number(minMoves), moves: Number(moves), step: Number(step) });
}

export function isPassedField(field, player) {
  const value = Number(field);
  return player === 'a' ? value > 10900 : value < 3000;
}

function compareNumbers(left, right) {
  return Number(left) - Number(right);
}
