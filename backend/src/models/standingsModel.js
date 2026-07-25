import { firstRow } from './modelUtils.js';

export const STANDINGS_LIMIT = 30;

export async function getStanding(db, rating) {
  const [rows] = await db.execute(
    `SELECT COUNT(id) + 1 AS standing
     FROM players
     WHERE active = 1
       AND rating > ?`,
    [rating]
  );

  return Number(firstRow(rows).standing);
}

export async function listStandings(db, { currentPlayerId = null, offset = 0, limit = STANDINGS_LIMIT } = {}) {
  const safeOffset = normalizeOffset(offset);
  const safeLimit = normalizeLimit(limit);
  const [rows] = await db.execute(
    `SELECT id, username, rating,
            IF(id = ?, 1, 0) AS current_player
     FROM players
     WHERE active = 1
       AND rating > 0
     ORDER BY rating DESC, current_player DESC
     LIMIT ${safeOffset}, ${safeLimit}`,
    [currentPlayerId || 0]
  );

  return addRanks(rows.map(mapStandingRow), safeOffset);
}

function addRanks(rows, offset) {
  let currentRating = null;
  let currentRank = offset;

  return rows.map((row, index) => {
    if (currentRating !== row.rating) {
      currentRank = offset + index + 1;
      currentRating = row.rating;
    }

    return {
      ...row,
      rank: currentRank
    };
  });
}

function mapStandingRow(row) {
  return {
    playerId: Number(row.id),
    username: row.username,
    rating: Number(row.rating),
    currentPlayer: Number(row.current_player) === 1
  };
}

function normalizeOffset(offset) {
  const value = Number(offset);

  if (!Number.isInteger(value) || value < 0) {
    return 0;
  }

  return value;
}

function normalizeLimit(limit) {
  const value = Number(limit);

  if (!Number.isInteger(value) || value < 1 || value > 100) {
    return STANDINGS_LIMIT;
  }

  return value;
}
