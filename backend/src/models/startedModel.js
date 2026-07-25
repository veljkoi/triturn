import { toDateTime } from './modelUtils.js';

export async function insertStarted(db, { playerId, gameId, startTime }) {
  const [result] = await db.execute(
    `INSERT INTO started (player_id, game_id, start_time, start_time_utc)
     VALUES (?, ?, ?, UTC_TIMESTAMP())`,
    [playerId, gameId, toDateTime(startTime)]
  );

  return result.affectedRows > 0;
}

export async function deleteStarted(db, { playerId, gameId }) {
  const [result] = await db.execute(
    `DELETE FROM started
     WHERE player_id = ? AND game_id = ?`,
    [playerId, gameId]
  );

  return result.affectedRows;
}

export async function deleteStartedForPlayer(db, playerId) {
  const [result] = await db.execute(
    `DELETE FROM started
     WHERE player_id = ?`,
    [playerId]
  );

  return result.affectedRows;
}

export async function listUnfinishedForPlayer(db, playerId) {
  const [rows] = await db.execute(
    `SELECT s.player_id, s.game_id, s.start_time_utc, s.start_time
     FROM started s
     LEFT JOIN played p ON s.player_id = p.player_id AND s.game_id = p.game_id
     WHERE s.player_id = ?
       AND p.id IS NULL`,
    [playerId]
  );

  return rows.map(mapStartedRow);
}

export async function listStaleRows(db, beforeUtcDateTime) {
  const [rows] = await db.execute(
    `SELECT player_id, game_id, start_time_utc, start_time
     FROM started
     WHERE start_time_utc < ?`,
    [toDateTime(beforeUtcDateTime)]
  );

  return rows.map(mapStartedRow);
}

export async function convertUnfinishedRows(db, playerId) {
  const unfinishedRows = await listUnfinishedForPlayer(db, playerId);

  for (const row of unfinishedRows) {
    await db.execute(
      `INSERT INTO played (game_id, player_id, start_time, moves, raw_moves, moves_counter, points)
       VALUES (?, ?, ?, '[]', '[]', 0, 0)`,
      [row.gameId, row.playerId, row.startTime]
    );
  }

  await deleteStartedForPlayer(db, playerId);
  return unfinishedRows.length;
}

function mapStartedRow(row) {
  return {
    playerId: Number(row.player_id),
    gameId: Number(row.game_id),
    startTimeUtc: row.start_time_utc,
    startTime: row.start_time
  };
}
