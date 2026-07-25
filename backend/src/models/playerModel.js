import { firstRow, toBoolean } from './modelUtils.js';

export const PLAYED_RATING_WINDOW = 20;

export async function findById(db, id) {
  const [rows] = await db.execute(
    `SELECT id, fb_id, username, password, email, rating, active, hash, session_id
     FROM players
     WHERE id = ?`,
    [id]
  );

  return mapPlayer(firstRow(rows));
}

export async function lockById(db, id) {
  const [rows] = await db.execute(
    `SELECT id
     FROM players
     WHERE id = ?
     FOR UPDATE`,
    [id]
  );

  return firstRow(rows) !== null;
}

export async function findByUsername(db, username) {
  const [rows] = await db.execute(
    `SELECT id, fb_id, username, password, email, rating, active, hash, session_id
     FROM players
     WHERE username = ?`,
    [username]
  );

  return mapPlayer(firstRow(rows));
}

export async function findBySessionId(db, sessionId) {
  const [rows] = await db.execute(
    `SELECT id, fb_id, username, password, email, rating, active, hash, session_id
     FROM players
     WHERE session_id = ?`,
    [sessionId]
  );

  return mapPlayer(firstRow(rows));
}

export async function findByFacebookId(db, facebookId) {
  const [rows] = await db.execute(
    `SELECT id, fb_id, username, password, email, rating, active, hash, session_id
     FROM players
     WHERE fb_id = ?`,
    [facebookId]
  );

  return mapPlayer(firstRow(rows));
}

export async function createPlayer(db, { username, password, email = '', active = true, hash = null }) {
  const [result] = await db.execute(
    `INSERT INTO players (username, password, email, active, hash)
     VALUES (?, ?, ?, ?, ?)`,
    [username, password, email, active ? 1 : 0, hash]
  );

  return findById(db, result.insertId);
}

export async function createFacebookPlayer(db, { facebookId, username }) {
  const [result] = await db.execute(
    `INSERT INTO players (fb_id, username)
     VALUES (?, ?)`,
    [facebookId, username]
  );

  return findById(db, result.insertId);
}

export async function updateProfile(db, id, { username, email, password }) {
  const fields = ['username = ?', 'email = ?'];
  const params = [username, email];

  if (password !== undefined) {
    fields.push('password = ?');
    params.push(password);
  }

  params.push(id);
  const [result] = await db.execute(
    `UPDATE players
     SET ${fields.join(', ')}
     WHERE id = ?`,
    params
  );

  return result.affectedRows > 0;
}

export async function updatePassword(db, id, password) {
  const [result] = await db.execute(
    `UPDATE players
     SET password = ?
     WHERE id = ?`,
    [password, id]
  );

  return result.affectedRows > 0;
}

export async function updateRating(db, id, rating) {
  const [result] = await db.execute(
    `UPDATE players
     SET rating = ?
     WHERE id = ?`,
    [rating, id]
  );

  return result.affectedRows > 0;
}

export async function calculateRating(db, id, limit = PLAYED_RATING_WINDOW) {
  const safeLimit = normalizeLimit(limit);
  const [rows] = await db.execute(
    `SELECT ROUND(SUM(points) / ?, 2) AS rating
     FROM (
       SELECT points
       FROM played
       WHERE player_id = ?
       ORDER BY start_time DESC
       LIMIT ${safeLimit}
     ) latest_played`,
    [safeLimit, id]
  );

  const row = firstRow(rows);
  return row && row.rating !== null ? Number(row.rating) : 0;
}

export async function setActivationHash(db, id, hash, active = false) {
  const [result] = await db.execute(
    `UPDATE players
     SET hash = ?, active = ?
     WHERE id = ?`,
    [hash, active ? 1 : 0, id]
  );

  return result.affectedRows > 0;
}

export async function activateByHash(db, hash) {
  const [result] = await db.execute(
    `UPDATE players
     SET active = 1, hash = NULL
     WHERE hash = ?`,
    [hash]
  );

  return result.affectedRows > 0;
}

export async function usernameExists(db, username, excludePlayerId = null) {
  const params = [username];
  let sql = `SELECT COUNT(id) AS count
             FROM players
             WHERE username = ?`;

  if (excludePlayerId !== null) {
    sql += ' AND id <> ?';
    params.push(excludePlayerId);
  }

  const [rows] = await db.execute(sql, params);
  return Number(firstRow(rows).count) > 0;
}

export async function findAvailableLevels(db, playerId = null) {
  if (playerId === null || playerId === undefined) {
    const [rows] = await db.execute(
      `SELECT DISTINCT level
       FROM games
       ORDER BY level`
    );
    return rows.map((row) => Number(row.level));
  }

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

function normalizeLimit(limit) {
  const value = Number(limit);

  if (!Number.isInteger(value) || value < 1 || value > 100) {
    return PLAYED_RATING_WINDOW;
  }

  return value;
}

function mapPlayer(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    facebookId: row.fb_id,
    username: row.username,
    password: row.password,
    email: row.email,
    rating: Number(row.rating),
    active: toBoolean(row.active),
    hash: row.hash,
    legacySessionId: row.session_id
  };
}
