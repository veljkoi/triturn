import { map1, map2, map3, map4, map5 } from "./maps.js";

const MAPS_BY_SIZE = { 1: map1, 2: map2, 3: map3, 4: map4, 5: map5 };

export function lookupDestinations(fields) {
  let current = MAPS_BY_SIZE[fields.length];
  if (!current) return [];
  for (const field of [...fields].map(Number).sort(compareNumbers)) {
    current = current?.[field];
    if (!current) return [];
  }
  return current;
}

export function moveDiff(previousState, nextState) {
  const removed = previousState.filter((value) => !nextState.includes(value)).sort(compareNumbers);
  const added = nextState.filter((value) => !previousState.includes(value));
  const previousCounts = countValues(previousState);
  const nextCounts = countValues(nextState);
  for (const [value, count] of nextCounts) {
    if (count > 1 && previousCounts.has(value) && count > previousCounts.get(value)) added.push(value);
  }
  return { removed, added: [...new Set(added)].sort(compareNumbers) };
}

export function isOuterField(field, player) {
  const value = Number(field);
  return Boolean(map1[value]) && (player === "a" ? value < 3000 : value > 10900);
}

export const compareNumbers = (left, right) => Number(left) - Number(right);

function countValues(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  return counts;
}
