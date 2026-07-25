import test from 'node:test';
import assert from 'node:assert/strict';

import { map1, map2, map3, map4, map5 } from '../../shared/game/maps.js';
import {
  fieldVertices,
  resolveTurnAxis,
  rotatePointAroundAxis
} from '../../frontend/js/turnAnimation.js';

const maps = [map1, map2, map3, map4, map5];

test('resolves a hinge for legal groups containing one through five triangles', () => {
  maps.forEach((map, index) => {
    const move = firstMove(map, index + 1);
    assert.ok(move, `missing size-${index + 1} fixture`);
    assert.ok(resolveTurnAxis(move.source, move.destination));
  });
});

test('points on the hinge remain stationary and rotation is rigid', () => {
  const axis = resolveTurnAxis([3100], [3110]);
  assert.ok(axis);
  const angle = Math.PI * 0.43;

  for (const endpoint of [axis.a, axis.b]) {
    const rotated = rotatePointAroundAxis(endpoint, axis, angle);
    assert.ok(close(rotated.x, endpoint.x));
    assert.ok(close(rotated.y, endpoint.y));
    assert.ok(close(rotated.z, 0));
  }

  const vertices = fieldVertices(3100);
  const rotated = vertices.map((point) => rotatePointAroundAxis(point, axis, angle));
  assert.ok(close(distance(vertices[0], vertices[1]), distance(rotated[0], rotated[1])));
  assert.ok(close(distance(vertices[1], vertices[2]), distance(rotated[1], rotated[2])));
});

test('forward and reverse moves use the same undirected hinge', () => {
  const forward = resolveTurnAxis([3100], [3110]);
  const reverse = resolveTurnAxis([3110], [3100]);
  assert.ok(forward);
  assert.ok(reverse);
  assert.equal(axisKey(forward), axisKey(reverse));
  assert.equal(resolveTurnAxis([3100], [5100]), null);
});

test("resolves an imaginary hinge between vertices of different triangles", () => {
  const source = [1100, 1101, 1111];
  const destination = [1200, 1201, 1210];
  assert.equal(hasSharedEdge(source, destination), false);

  const axis = resolveTurnAxis(source, destination);
  const reverse = resolveTurnAxis(destination, source);
  assert.ok(axis);
  assert.ok(reverse);
  assert.equal(axisKey(axis), "0,240|60,240");
  assert.equal(axisKey(axis), axisKey(reverse));
});

function firstMove(map, size) {
  function visit(node, source) {
    if (source.length === size) {
      for (const destination of node || []) {
        if (resolveTurnAxis(source, destination)) return { source, destination };
      }
      return null;
    }
    for (const [field, child] of Object.entries(node || {})) {
      const found = visit(child, [...source, Number(field)]);
      if (found) return found;
    }
    return null;
  }
  return visit(map, []);
}

function distance(left, right) {
  return Math.hypot(
    right.x - left.x,
    right.y - left.y,
    (right.z || 0) - (left.z || 0)
  );
}

function axisKey(axis) {
  return [pointKey(axis.a), pointKey(axis.b)].sort().join('|');
}

function hasSharedEdge(source, destination) {
  const destinationEdges = edges(destination);
  return [...edges(source)].some((edge) => destinationEdges.has(edge));
}

function edges(fields) {
  const result = new Set();
  for (const field of fields) {
    const vertices = fieldVertices(field);
    vertices.forEach((point, index) => {
      const next = vertices[(index + 1) % vertices.length];
      result.add([pointKey(point), pointKey(next)].sort().join("|"));
    });
  }
  return result;
}

function pointKey(point) {
  return `${point.x},${point.y}`;
}

function close(left, right) {
  return Math.abs(left - right) < 1e-6;
}
