import * as playerModel from '../models/playerModel.js';
import { hashPassword, publicPlayer } from './authService.js';
import { appError as serviceError } from '../core/errors.js';
import { isValidEmail } from '../core/validation.js';

export async function getProfile(db, playerId) {
  const player = await requirePlayer(db, playerId);
  return publicPlayer(player);
}

export async function updateProfile(db, playerId, { username, email = '', password, repeatPassword }) {
  const player = await requirePlayer(db, playerId);
  const nextUsername = username ?? player.username;
  const nextEmail = email ?? '';

  if (!nextUsername) {
    throw serviceError(400, 'USERNAME_REQUIRED', 'Username is required.');
  }

  if (nextUsername.length > 255) {
    throw serviceError(400, 'USERNAME_TOO_LONG', 'Username can have max 255 characters.');
  }

  if (nextUsername !== player.username && await playerModel.usernameExists(db, nextUsername, playerId)) {
    throw serviceError(409, 'USERNAME_TAKEN', 'Username already exists.');
  }

  if (nextEmail && !isValidEmail(nextEmail)) {
    throw serviceError(400, 'INVALID_EMAIL', 'Email is not a valid email address.');
  }

  const updates = {
    username: nextUsername,
    email: nextEmail
  };

  if (password) {
    if (password !== repeatPassword) {
      throw serviceError(400, 'PASSWORD_MISMATCH', 'Passwords do not match.');
    }

    updates.password = await hashPassword(password);
  }

  try {
    await playerModel.updateProfile(db, playerId, updates);
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw serviceError(409, 'USERNAME_TAKEN', 'Username already exists.');
    }
    throw error;
  }
  return getProfile(db, playerId);
}

export async function getAvailableLevels(db, playerId = null) {
  return playerModel.findAvailableLevels(db, playerId);
}

async function requirePlayer(db, playerId) {
  if (!playerId) {
    throw serviceError(401, 'NOT_LOGGED_IN', 'You are not logged in.');
  }

  const player = await playerModel.findById(db, playerId);

  if (!player || !player.active) {
    throw serviceError(401, 'NOT_LOGGED_IN', 'You are not logged in.');
  }

  return player;
}
