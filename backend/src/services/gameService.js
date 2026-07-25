import crypto from 'node:crypto';
import * as gameModel from '../models/gameModel.js';
import * as playedModel from '../models/playedModel.js';
import * as playerModel from '../models/playerModel.js';
import * as startedModel from '../models/startedModel.js';
import { prepareMoves } from '../game/moves.js';
import { getMaxPoints, getPoints, getQuitMoveCounter, getStep, isEnd, TIME_MOVE_SECONDS, TIME_SELECTION_SECONDS } from '../game/scoring.js';
import { validatePlayerState } from '../game/validation.js';
import { appError as gameError } from '../core/errors.js';
import { toBoolean } from '../core/validation.js';

const INVALID_MOVE_MESSAGE = 'INVALID MOVE! THE GAME IS OVER.';

export async function startGame(db, session, { level, timezoneOffset = 0 } = {}) {
  const normalizedLevel = normalizeLevel(level);
  const playerId = session?.playerId ?? null;
  const game = await gameModel.findRandomByLevel(db, normalizedLevel, {
    excludePlayedByPlayerId: playerId
  });

  if (!game) {
    throw gameError(
      404,
      'NO_GAME_AVAILABLE',
      `There are no unplayed games of level ${normalizedLevel}. Please select another level.`
    );
  }

  const state = createGameState(game, timezoneOffset, session.id);
  session.gameState = state;

  if (playerId) {
    await startedModel.insertStarted(db, {
      playerId,
      gameId: game.id,
      startTime: state.startTime
    });
  }

  return publicGameState(state);
}

export function move(session, playerState) {
  const state = requireGameState(session);

  if (!validateAndAdvance(state, playerState)) {
    return {
      valid: false,
      message: INVALID_MOVE_MESSAGE,
      move: []
    };
  }

  if (isEnd(state)) {
    return {
      valid: false,
      message: '',
      move: []
    };
  }

  const nextMove = nextComputerMove(state);

  return {
    valid: true,
    message: '',
    move: nextMove
  };
}

export function timeout(session) {
  const state = requireGameState(session);
  const limit = Number(state.userMoveCounter || 0) < 1 ? TIME_SELECTION_SECONDS : TIME_MOVE_SECONDS;
  const elapsedSeconds = currentUnixSeconds() - Number(state.time || 0);

  if (elapsedSeconds < limit - 1) {
    throw gameError(409, 'TIMER_NOT_EXPIRED', 'The move timer has not expired.');
  }

  state.userMoves = Array.isArray(state.userMoves) ? state.userMoves : [];
  state.userMoves.push(Array.isArray(state.player) ? [...state.player] : []);
  state.userMoveCounter = Number(state.userMoveCounter || 0) + 1;

  if (isEnd(state)) {
    return { valid: false, message: '', move: [] };
  }

  return { valid: true, message: '', move: nextComputerMove(state) };
}

export async function saveGame(db, session, { validate = false, playerState = [] } = {}) {
  const state = requireGameState(session);

  if (toBoolean(validate) && !validateAndAdvance(state, playerState)) {
    return {
      valid: false,
      points: 0,
      message: INVALID_MOVE_MESSAGE
    };
  }

  const points = getPoints(state);
  const response = {
    valid: true,
    error: false,
    saved: false,
    points,
    maxPoints: getMaxPoints(state.level),
    message: scoreMessage(points, state.level)
  };

  if (session.playerId) {
    state.saveId ||= createSaveId(session.id, state.id, state.startTime);
    await withTransaction(db, async (connection) => {
      await playerModel.lockById(connection, session.playerId);
      const shouldPersist = points > 0 || await playedModel.allowZeroPointSave(connection, session.playerId);

      if (shouldPersist) {
        await playedModel.insertPlayed(connection, {
          gameId: state.id,
          playerId: session.playerId,
          saveId: state.saveId,
          startTime: state.startTime,
          moves: prepareMoves(state.userMoves),
          rawMoves: state.userMoves,
          movesCounter: Math.max(0, state.userMoveCounter - 1),
          points
        });

        const rating = await playerModel.calculateRating(connection, session.playerId);
        await playerModel.updateRating(connection, session.playerId, rating);
        response.rating = rating;
      }

      await startedModel.deleteStarted(connection, {
        playerId: session.playerId,
        gameId: state.id
      });
    });
    response.saved = true;
  }

  session.gameState = null;
  return response;
}

export async function quitGame(db, session) {
  const state = requireGameState(session);
  state.userMoveCounter = getQuitMoveCounter(state);
  return saveGame(db, session, { validate: false });
}

export async function clearCurrentGame(db, session) {
  if (!session?.gameState) {
    return { cleared: false };
  }

  const state = session.gameState;

  if (session.playerId && state.id) {
    await startedModel.deleteStarted(db, {
      playerId: session.playerId,
      gameId: state.id
    });
  }

  session.gameState = null;
  return { cleared: true };
}

function createGameState(game, timezoneOffset, sessionId) {
  const level = Number(game.level);
  const step = getStep(level);
  const startTime = localStartTime(timezoneOffset);

  return {
    id: game.id,
    obstacles: game.obstacles,
    moves: game.moves,
    moveCounter: 0,
    minMoves: Number(game.minMoves || 0),
    numberOfObstacles: game.numberOfObstacles,
    level,
    step,
    userMoves: [],
    userMoveCounter: 0,
    player: [],
    saveId: createSaveId(sessionId, game.id, startTime),
    startTime,
    time: currentUnixSeconds()
  };
}

function publicGameState(state) {
  return {
    gameId: state.id,
    level: state.level,
    obstacles: state.obstacles,
    minMoves: state.minMoves,
    step: state.step,
    maxPoints: getMaxPoints(state.level)
  };
}

function validateAndAdvance(state, playerState) {
  const normalizedPlayerState = normalizePlayerState(playerState);
  const elapsedSeconds = currentUnixSeconds() - Number(state.time || 0);

  if (!validatePlayerState(normalizedPlayerState, state, { elapsedSeconds })) {
    return false;
  }

  state.player = normalizedPlayerState;
  state.userMoves = Array.isArray(state.userMoves) ? state.userMoves : [];
  state.userMoves.push(normalizedPlayerState);
  state.userMoveCounter = Number(state.userMoveCounter || 0) + 1;
  state.time = currentUnixSeconds();

  return true;
}

function getNextMove(state) {
  state.moves = Array.isArray(state.moves) ? state.moves : [];
  state.moveCounter = Number(state.moveCounter || 0);

  if (state.moveCounter > state.moves.length - 1) {
    state.moveCounter++;
    return false;
  }

  const nextMove = state.moves[state.moveCounter];
  state.moveCounter++;
  return nextMove;
}

function nextComputerMove(state) {
  const nextMove = getNextMove(state);
  state.time = currentUnixSeconds() + computerAnimationSeconds(nextMove);
  return nextMove;
}

function requireGameState(session) {
  if (!session?.gameState) {
    throw gameError(409, 'NO_ACTIVE_GAME', 'There is no active game in this session.');
  }

  return session.gameState;
}

function normalizeLevel(level) {
  const value = Number(level);

  if (!Number.isInteger(value) || value < 1) {
    throw gameError(400, 'INVALID_LEVEL', 'A positive integer level is required.');
  }

  return value;
}

function normalizePlayerState(playerState) {
  if (!Array.isArray(playerState)) {
    throw gameError(400, 'INVALID_PLAYER_STATE', 'Player state must be an array.');
  }

  return playerState.map((field) => Number(field));
}

function computerAnimationSeconds(move) {
  return Array.isArray(move) ? Math.ceil(move.length * 0.6) : 0;
}

function createSaveId(sessionId, gameId, startTime) {
  return crypto.createHash('sha256').update(`${sessionId}:${gameId}:${startTime}`).digest('hex').slice(0, 36);
}

async function withTransaction(db, callback) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

function localStartTime(timezoneOffset) {
  let offset = Number(timezoneOffset);

  if (!Number.isFinite(offset) || offset < -720 || offset > 720) {
    offset = 0;
  }

  const date = new Date();
  const milliseconds = Math.abs(Math.trunc(offset)) * 60 * 1000;

  if (offset < 0) {
    date.setTime(date.getTime() + milliseconds);
  } else {
    date.setTime(date.getTime() - milliseconds);
  }

  return formatDateTime(date);
}

function currentUnixSeconds() {
  return Math.floor(Date.now() / 1000);
}

function formatDateTime(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function scoreMessage(points, level) {
  return `GAME OVER - SCORE: ${points}/${getMaxPoints(level)}`;
}
