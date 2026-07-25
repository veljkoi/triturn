import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyMove,
  applyPreparedMove,
  findDestinationGroups,
  fullPlayerState,
  getSuggestionState,
  isInitialField,
  isPassedField,
  previewPoints
} from '../../frontend/js/gameRules.js';
import * as frontendMaps from '../../frontend/js/maps.js';
import * as backendMaps from '../src/game/maps.js';

test('frontend and backend use identical geometry maps', () => {
  for (const name of ['map1', 'map2', 'map3', 'map4', 'map5']) {
    assert.deepEqual(frontendMaps[name], backendMaps[name]);
  }
});

test('initial selections are restricted to the correct outside edge', () => {
  assert.equal(isInitialField(1100, 'a'), true);
  assert.equal(isInitialField(3100, 'a'), false);
  assert.equal(isInitialField(12100, 'b'), true);
  assert.equal(isInitialField(10100, 'b'), false);
});

test('suggestions match the legacy maps and filter obstacles', () => {
  assert.deepEqual(getSuggestionState([1100]).groups, [[1111], [1110]]);
  assert.deepEqual(
    getSuggestionState([1100], { obstacles: [1111] }).groups,
    [[1110]]
  );
  assert.deepEqual(
    getSuggestionState([1100], { active: [1100, 1110] }).groups,
    [[1111]]
  );
});

test('destination lookup returns every group containing a clicked suggestion', () => {
  const suggestions = { groups: [[1, 2], [2, 3]], fields: [1, 2, 3], ambiguous: [2] };
  assert.deepEqual(findDestinationGroups(suggestions, 2), [[1, 2], [2, 3]]);
});

test('moves separate passed fields from visible player state', () => {
  const next = applyMove(
    { active: [10500, 10501], passed: [] },
    [10500],
    [11500],
    'a'
  );
  assert.deepEqual(next, { active: [10501], passed: [11500] });
  assert.equal(isPassedField(11500, 'a'), true);
  assert.equal(isPassedField(2100, 'b'), true);
  assert.deepEqual(fullPlayerState(next.active, next.passed), [10501, 11500]);
});

test('prepared initial and subsequent moves reproduce complete state', () => {
  const initial = applyPreparedMove(
    { active: [], passed: [] },
    [1100, 1200, 1300, 1400, 1500],
    'a'
  );
  assert.deepEqual(initial.active, [1100, 1200, 1300, 1400, 1500]);

  const moved = applyPreparedMove(initial, [1100, 1111], 'a');
  assert.deepEqual(moved.active, [1200, 1300, 1400, 1500, 1111]);
});

test('point previews preserve both legacy decay formulas', () => {
  assert.equal(previewPoints({ level: 4, minMoves: 5, moves: 5, step: 1.5 }), 12);
  assert.equal(previewPoints({ level: 4, minMoves: 5, moves: 7, step: 1.5 }), 9);
  assert.equal(previewPoints({ level: 10, minMoves: 8, moves: 10, step: 2 }), 25);
  assert.equal(previewPoints({ level: 1, minMoves: 1, moves: 20, step: 0.5 }), 0);
});
