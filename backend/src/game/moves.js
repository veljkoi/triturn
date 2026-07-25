import { getMapsForRemovedFields, getMoveDiff } from './validation.js';

export function prepareMoves(moves) {
  const prepared = [];

  if (!Array.isArray(moves) || moves.length === 0) {
    return prepared;
  }

  prepared.push(moves[0]);

  for (let index = 1; index < moves.length; index++) {
    const previous = moves[index - 1];
    const current = moves[index];

    if (!Array.isArray(previous) || previous.length === 0) {
      prepared.push(current);
      continue;
    }

    const { removed, added } = getMoveDiff(previous, current);

    if (removed.length === 0) {
      prepared.push([]);
      continue;
    }

    if (removed.length === 1 || removed.length === 2) {
      prepared.push([...removed, added[0]]);
      continue;
    }

    const maps = getMapsForRemovedFields(removed);

    if (!maps) {
      continue;
    }

    const fields = maps.flat();
    const fieldCounts = countValues(fields);

    for (const field of added) {
      if (fieldCounts.get(field) === 1) {
        prepared.push([...removed, field]);
        break;
      }
    }
  }

  return prepared;
}

export function prepareMovesJson(moves) {
  return JSON.stringify(prepareMoves(moves));
}

function countValues(values) {
  const counts = new Map();

  for (const value of values) {
    counts.set(value, (counts.get(value) || 0) + 1);
  }

  return counts;
}
