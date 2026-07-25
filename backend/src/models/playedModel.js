import { firstRow, parseJson } from './modelUtils.js';

export const PLAYED_HISTORY_LIMIT = 20;

export async function insertPlayed(db, { gameId, playerId, saveId, startTime, moves, rawMoves, movesCounter, points }) {
  const [result] = await db.execute(
    `INSERT INTO played (game_id, player_id, save_id, start_time, moves, raw_moves, moves_counter, points)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
    [
      gameId,
      playerId,
      saveId,
      startTime,
      JSON.stringify(moves ?? []),
      JSON.stringify(rawMoves ?? []),
      movesCounter,
      points
    ]
  );

  return result.insertId;
}

export async function listPlayerHistory(db, playerId, limit = PLAYED_HISTORY_LIMIT) {
  const safeLimit = normalizeLimit(limit);
  const [rows] = await db.execute(
    `SELECT p.id,
            DATE_FORMAT(p.start_time, '%Y-%m-%d %H:%i') AS start_time,
            p.points,
            p.moves_counter,
            g.level * 3 AS max_points,
            g.level
     FROM played p
     INNER JOIN games g ON p.game_id = g.id
     WHERE p.player_id = ?
     ORDER BY p.id DESC
     LIMIT ${safeLimit}`,
    [playerId]
  );

  return rows.map(mapHistoryRow);
}

export async function findReplayById(db, { id, playerId }) {
  const [rows] = await db.execute(
    `SELECT p.id,
            p.game_id,
            p.player_id,
            p.moves AS a_moves,
            p.raw_moves AS a_raw_moves,
            DATE_FORMAT(p.start_time, '%Y-%m-%d %H:%i') AS start_time,
            p.points,
            p.moves_counter,
            g.obstacles,
            g.moves AS b_moves,
            g.raw_moves AS b_raw_moves,
            g.level,
            g.level * 3 AS max_points
     FROM played p
     INNER JOIN games g ON p.game_id = g.id
     WHERE p.id = ? AND p.player_id = ?`,
    [id, playerId]
  );

  return mapReplay(firstRow(rows));
}

export async function sumLatestPoints(db, playerId, limit = PLAYED_HISTORY_LIMIT) {
  const safeLimit = normalizeLimit(limit);
  const [rows] = await db.execute(
    `SELECT COALESCE(SUM(points), 0) AS points
     FROM (
       SELECT points
       FROM played
       WHERE player_id = ?
       ORDER BY start_time DESC
       LIMIT ${safeLimit}
     ) latest_played`,
    [playerId]
  );

  return Number(firstRow(rows).points);
}

export async function allowZeroPointSave(db, playerId, limit = PLAYED_HISTORY_LIMIT) {
  const safeLimit = normalizeLimit(limit);
  const [rows] = await db.execute(
    `SELECT IF(SUM(latest_played.points) > 0, 1, 0) AS allow_save
     FROM (
       SELECT points
       FROM played
       WHERE player_id = ?
       ORDER BY id DESC
       LIMIT ${safeLimit}
     ) latest_played`,
    [playerId]
  );

  return Number(firstRow(rows).allow_save || 0) === 1;
}

function normalizeLimit(limit) {
  const value = Number(limit);

  if (!Number.isInteger(value) || value < 1 || value > 100) {
    return PLAYED_HISTORY_LIMIT;
  }

  return value;
}

function mapHistoryRow(row) {
  return {
    id: Number(row.id),
    startTime: row.start_time,
    points: row.points === null ? null : Number(row.points),
    movesCounter: Number(row.moves_counter),
    maxPoints: Number(row.max_points),
    level: Number(row.level)
  };
}

function mapReplay(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    gameId: Number(row.game_id),
    playerId: Number(row.player_id),
    playerMoves: parseJson(row.a_moves, []),
    playerRawMoves: parseJson(row.a_raw_moves, []),
    startTime: row.start_time,
    points: row.points === null ? null : Number(row.points),
    movesCounter: Number(row.moves_counter),
    obstacles: parseJson(row.obstacles, []),
    gameMoves: parseJson(row.b_moves, []),
    gameRawMoves: parseJson(row.b_raw_moves, []),
    level: Number(row.level),
    maxPoints: Number(row.max_points)
  };
}
