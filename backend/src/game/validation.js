import { isOuterField, lookupDestinations, moveDiff } from '../../../shared/game/geometry.js';
import { TIME_MOVE_SECONDS, TIME_SELECTION_SECONDS, TIME_TOLERANCE_SECONDS } from './scoring.js';

export function validateInitialSelection(playerState, { elapsedSeconds = 0 } = {}) {
  if (!isFiveFieldState(playerState) || new Set(playerState).size !== 5) {
    return false;
  }

  if (elapsedSeconds > TIME_SELECTION_SECONDS + TIME_TOLERANCE_SECONDS) {
    return false;
  }

  return playerState.every((field) => isOuterField(field, 'a'));
}

export function validateMove(previousState, nextState, { elapsedSeconds = 0 } = {}) {
  if (!isFiveFieldState(previousState) || !isFiveFieldState(nextState)) {
    return false;
  }

  const { removed, added } = getMoveDiff(previousState, nextState);

  if (removed.length === 0) {
    return false;
  }

  if (elapsedSeconds > TIME_MOVE_SECONDS + TIME_TOLERANCE_SECONDS) {
    return false;
  }

  const maps = getMapsForRemovedFields(removed);
  return Array.isArray(maps) && containsArray(maps, added);
}

export function validatePlayerState(playerState, gameState, options = {}) {
  const previousState = gameState.player || [];
  const userMoveCounter = gameState.userMoveCounter || 0;

  if (hasObstacle(playerState, gameState.obstacles)) {
    return false;
  }

  if (userMoveCounter < 1) {
    return validateInitialSelection(playerState, options);
  }

  return validateMove(previousState, playerState, options);
}

export const getMoveDiff = moveDiff;

export function getMapsForRemovedFields(removed) {
  return lookupDestinations(removed);
}

function containsArray(arrays, candidate) {
  return arrays.some((item) => arraysEqual(item, candidate));
}

function arraysEqual(left, right) {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((value, index) => value === right[index]);
}

function isFiveFieldState(state) {
  return Array.isArray(state) && state.length === 5 && state.every(Number.isInteger);
}

function hasObstacle(playerState, obstacles = []) {
  const blocked = new Set((obstacles || []).map(Number));
  return playerState.some((field) => blocked.has(field));
}
