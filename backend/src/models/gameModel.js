import { firstRow, parseJson } from './modelUtils.js';

export async function countByLevel(db, level, { excludePlayedByPlayerId = null } = {}) {
  if (excludePlayedByPlayerId === null || excludePlayedByPlayerId === undefined) {
    const [rows] = await db.execute(
      `SELECT COUNT(*) AS count
       FROM games
       WHERE level = ?`,
      [level]
    );
    return Number(firstRow(rows).count);
  }

  const [rows] = await db.execute(
    `SELECT COUNT(*) AS count
     FROM games
     WHERE level = ?
       AND id NOT IN (
         SELECT game_id
         FROM played
         WHERE player_id = ?
       )`,
    [level, excludePlayedByPlayerId]
  );

  return Number(firstRow(rows).count);
}

export async function findRandomByLevel(db, level, { excludePlayedByPlayerId = null } = {}) {
  const count = await countByLevel(db, level, { excludePlayedByPlayerId });

  if (count < 1) {
    return null;
  }

  const offset = Math.floor(Math.random() * count);

  if (excludePlayedByPlayerId === null || excludePlayedByPlayerId === undefined) {
    const [rows] = await db.execute(
      `SELECT id, obstacles, moves, raw_moves, level, hash, time_usage, memory_usage,
              created, number_of_obstacles, min_moves, new_level
       FROM games
       WHERE level = ?
       LIMIT ${offset}, 1`,
      [level]
    );
    return mapGame(firstRow(rows));
  }

  const [rows] = await db.execute(
    `SELECT id, obstacles, moves, raw_moves, level, hash, time_usage, memory_usage,
            created, number_of_obstacles, min_moves, new_level
     FROM games
     WHERE level = ?
       AND id NOT IN (
         SELECT game_id
         FROM played
         WHERE player_id = ?
       )
     LIMIT ${offset}, 1`,
    [level, excludePlayedByPlayerId]
  );

  return mapGame(firstRow(rows));
}

export async function findById(db, id) {
  const [rows] = await db.execute(
    `SELECT id, obstacles, moves, raw_moves, level, hash, time_usage, memory_usage,
            created, number_of_obstacles, min_moves, new_level
     FROM games
     WHERE id = ?`,
    [id]
  );

  return mapGame(firstRow(rows));
}

export async function findUnplayedLevels(db, playerId) {
  const [rows] = await db.execute(
    `SELECT DISTINCT level
     FROM games
     WHERE id NOT IN (
       SELECT game_id
       FROM played
       WHERE player_id = ?
     )
     ORDER BY level`,
    [playerId]
  );

  return rows.map((row) => Number(row.level));
}

function mapGame(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    obstacles: parseJson(row.obstacles, []),
    moves: parseJson(row.moves, []),
    rawMoves: parseJson(row.raw_moves, []),
    level: Number(row.level),
    hash: row.hash,
    timeUsage: row.time_usage === null ? null : Number(row.time_usage),
    memoryUsage: row.memory_usage === null ? null : Number(row.memory_usage),
    created: row.created,
    numberOfObstacles: row.number_of_obstacles === null ? null : Number(row.number_of_obstacles),
    minMoves: row.min_moves === null ? null : Number(row.min_moves),
    newLevel: row.new_level === null ? null : Number(row.new_level)
  };
}
