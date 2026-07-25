const EPSILON = 1e-6;

export function fieldVertices(field) {
  const value = String(Number(field));
  if (value.length < 4) return [];
  const suffix = value.slice(-2);
  const y = Number(value.slice(-3, -2));
  const x = Number(value.slice(0, -3));
  if (!Number.isInteger(x) || !Number.isInteger(y)) return [];

  const left = (x - 1) * 60;
  const right = left + 60;
  const centerX = left + 30;
  const centerY = 330 - y * 60;
  const top = centerY - 30;
  const bottom = centerY + 30;

  if (suffix === '00') return [{ x: centerX, y: centerY }, { x: left, y: bottom }, { x: left, y: top }];
  if (suffix === '01') return [{ x: centerX, y: centerY }, { x: right, y: bottom }, { x: right, y: top }];
  if (suffix === '10') return [{ x: centerX, y: centerY }, { x: left, y: top }, { x: right, y: top }];
  if (suffix === '11') return [{ x: centerX, y: centerY }, { x: left, y: bottom }, { x: right, y: bottom }];
  return [];
}

export function resolveTurnAxis(source, destination) {
  const sourceBoundary = boundaryEdges(source);
  const destinationKeys = new Set(boundaryEdges(destination).map(({ key }) => key));
  const shared = sourceBoundary.filter(({ key }) => destinationKeys.has(key));
  if (!shared.length) {
    let axis = resolveVertexAxis(source, destination);
    const centroid = groupCentroid(source);
    if (!axis || !centroid) return null;
    if (cross(axis.a, axis.b, centroid) < 0) axis = { a: axis.b, b: axis.a };
    return axis;
  }

  const groups = [];
  for (const edge of shared) {
    let group = groups.find((candidate) => collinear(candidate[0].a, candidate[0].b, edge.a)
      && collinear(candidate[0].a, candidate[0].b, edge.b));
    if (!group) {
      group = [];
      groups.push(group);
    }
    group.push(edge);
  }

  const best = groups.sort((left, right) => totalLength(right) - totalLength(left))[0];
  let axis = farthestPair(best.flatMap(({ a, b }) => [a, b]));
  const centroid = groupCentroid(source);
  if (!axis || !centroid) return null;
  if (cross(axis.a, axis.b, centroid) < 0) axis = { a: axis.b, b: axis.a };
  return axis;
}

export function rotatePointAroundAxis(point, axis, angle) {
  const dx = axis.b.x - axis.a.x;
  const dy = axis.b.y - axis.a.y;
  const length = Math.hypot(dx, dy);
  if (!length) return { x: point.x, y: point.y, z: 0 };

  const ux = dx / length;
  const uy = dy / length;
  const px = point.x - axis.a.x;
  const py = point.y - axis.a.y;
  const parallel = ux * px + uy * py;
  const perpendicularX = px - ux * parallel;
  const perpendicularY = py - uy * parallel;
  const cosine = Math.cos(angle);

  return {
    x: axis.a.x + ux * parallel + perpendicularX * cosine,
    y: axis.a.y + uy * parallel + perpendicularY * cosine,
    z: (ux * py - uy * px) * Math.sin(angle)
  };
}

export function projectPoint(point) {
  return { x: point.x + point.z * 0.28, y: point.y - point.z * 0.45 };
}

export function pointsAttribute(points) {
  return points.map(({ x, y }) => `${round(x)},${round(y)}`).join(' ');
}

function boundaryEdges(fields) {
  const edges = new Map();
  for (const field of new Set((fields || []).map(Number))) {
    const vertices = fieldVertices(field);
    for (let index = 0; index < vertices.length; index++) {
      const a = vertices[index];
      const b = vertices[(index + 1) % vertices.length];
      const key = edgeKey(a, b);
      const entry = edges.get(key) || { key, a, b, count: 0 };
      entry.count++;
      edges.set(key, entry);
    }
  }
  return [...edges.values()].filter(({ count }) => count === 1);
}

function resolveVertexAxis(source, destination) {
  const sourceVertices = uniqueVertices(source);
  const destinationKeys = new Set(uniqueVertices(destination).map(pointKey));
  const sharedVertices = sourceVertices.filter((point) => destinationKeys.has(pointKey(point)));
  const candidates = [];

  for (let left = 0; left < sharedVertices.length; left++) {
    for (let right = left + 1; right < sharedVertices.length; right++) {
      const axis = { a: sharedVertices[left], b: sharedVertices[right] };
      if (axisLength(axis) < EPSILON) continue;
      if (matchesReflection(source, destination, axis)) candidates.push(axis);
    }
  }

  return candidates.sort((left, right) => axisLength(right) - axisLength(left))[0] || null;
}

function uniqueVertices(fields) {
  const vertices = new Map();
  for (const field of new Set((fields || []).map(Number))) {
    for (const point of fieldVertices(field)) vertices.set(pointKey(point), point);
  }
  return [...vertices.values()];
}

function matchesReflection(source, destination, axis) {
  const reflected = source.map((field) =>
    polygonKey(fieldVertices(field).map((point) => rotatePointAroundAxis(point, axis, Math.PI))));
  const target = destination.map((field) => polygonKey(fieldVertices(field)));
  return multisetKey(reflected) === multisetKey(target);
}

function polygonKey(points) {
  return points.map(pointKey).sort().join("|");
}

function multisetKey(values) {
  return [...values].sort().join("/");
}

function axisLength(axis) {
  return Math.hypot(axis.b.x - axis.a.x, axis.b.y - axis.a.y);
}

function edgeKey(a, b) {
  const left = pointKey(a);
  const right = pointKey(b);
  return left < right ? `${left}|${right}` : `${right}|${left}`;
}

function pointKey(point) {
  return `${round(point.x)},${round(point.y)}`;
}

function groupCentroid(fields) {
  const points = [...new Set((fields || []).map(Number))].flatMap(fieldVertices);
  if (!points.length) return null;
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length
  };
}

function collinear(a, b, point) {
  return Math.abs(cross(a, b, point)) < EPSILON;
}

function cross(a, b, point) {
  return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
}

function totalLength(edges) {
  return edges.reduce((sum, { a, b }) => sum + Math.hypot(b.x - a.x, b.y - a.y), 0);
}

function farthestPair(points) {
  let result = null;
  let maxDistance = -1;
  for (let left = 0; left < points.length; left++) {
    for (let right = left + 1; right < points.length; right++) {
      const distance = Math.hypot(points[right].x - points[left].x, points[right].y - points[left].y);
      if (distance > maxDistance) {
        maxDistance = distance;
        result = { a: points[left], b: points[right] };
      }
    }
  }
  return result;
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}
