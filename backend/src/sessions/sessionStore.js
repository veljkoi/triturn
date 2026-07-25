import crypto from 'node:crypto';

const SESSION_ID_BYTES = 32;
const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 30;

export class SessionStore {
  constructor(db, options = {}) {
    this.db = db;
    this.ttlSeconds = Number(options.ttlSeconds || DEFAULT_TTL_SECONDS);
  }

  async create(data = {}) {
    const session = {
      id: createSessionId(),
      playerId: data.playerId ?? null,
      gameState: data.gameState ?? null,
      createdAt: nowDateTime(),
      updatedAt: nowDateTime(),
      expiresAt: futureDateTime(this.ttlSeconds)
    };

    await this.db.execute(
      `INSERT INTO sessions (id, player_id, game_state, created_at, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.playerId,
        encodeJson(session.gameState),
        session.createdAt,
        session.updatedAt,
        session.expiresAt
      ]
    );

    return session;
  }

  async get(id) {
    if (!id) {
      return null;
    }

    const [rows] = await this.db.execute(
      `SELECT id, player_id, game_state, created_at, updated_at, expires_at
       FROM sessions
       WHERE id = ? AND expires_at > UTC_TIMESTAMP()`,
      [id]
    );

    if (rows.length < 1) {
      return null;
    }

    return mapSession(rows[0]);
  }

  async save(session) {
    session.updatedAt = nowDateTime();
    session.expiresAt = futureDateTime(this.ttlSeconds);

    const [result] = await this.db.execute(
      `UPDATE sessions
       SET player_id = ?, game_state = ?, updated_at = ?, expires_at = ?
       WHERE id = ?`,
      [
        session.playerId ?? null,
        encodeJson(session.gameState ?? null),
        session.updatedAt,
        session.expiresAt,
        session.id
      ]
    );

    return result.affectedRows > 0;
  }

  async destroy(id) {
    if (!id) {
      return 0;
    }

    const [result] = await this.db.execute(
      `DELETE FROM sessions
       WHERE id = ?`,
      [id]
    );

    return result.affectedRows;
  }

  async deleteExpired() {
    const [result] = await this.db.execute(
      `DELETE FROM sessions
       WHERE expires_at <= UTC_TIMESTAMP()`
    );

    return result.affectedRows;
  }
}

export function signSessionId(sessionId, secret) {
  const signature = crypto
    .createHmac('sha256', secret)
    .update(sessionId)
    .digest('base64url');

  return `${sessionId}.${signature}`;
}

export function verifySignedSessionId(value, secret) {
  if (!value || !secret) {
    return null;
  }

  const separatorIndex = value.lastIndexOf('.');

  if (separatorIndex === -1) {
    return null;
  }

  const sessionId = value.slice(0, separatorIndex);
  const signature = value.slice(separatorIndex + 1);
  const expected = signSessionId(sessionId, secret).slice(separatorIndex + 1);

  if (!safeEqual(signature, expected)) {
    return null;
  }

  return sessionId;
}

function createSessionId() {
  return crypto.randomBytes(SESSION_ID_BYTES).toString('base64url');
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function mapSession(row) {
  return {
    id: row.id,
    playerId: row.player_id === null ? null : Number(row.player_id),
    gameState: decodeJson(row.game_state),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at
  };
}

function encodeJson(value) {
  return value === null || value === undefined ? null : JSON.stringify(value);
}

function decodeJson(value) {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value);
  } catch (error) {
    return null;
  }
}

function nowDateTime() {
  return formatDateTime(new Date());
}

function futureDateTime(ttlSeconds) {
  return formatDateTime(new Date(Date.now() + ttlSeconds * 1000));
}

function formatDateTime(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}
