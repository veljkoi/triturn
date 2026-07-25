import crypto from 'node:crypto';
import * as playerModel from '../models/playerModel.js';
import { appError as authError } from '../core/errors.js';
import { isValidEmail } from '../core/validation.js';

const LEGACY_SALT = '3#&ihG98l33_';
const SCRYPT_PREFIX = 'scrypt';
const SCRYPT_KEY_LENGTH = 64;

export async function getSessionPlayer(db, session) {
  if (!session || !session.playerId) {
    return null;
  }

  const player = await playerModel.findById(db, session.playerId);

  if (!player || !player.active) {
    return null;
  }

  return publicPlayer(player);
}

export async function login(db, { username, password }) {
  if (!username || !password) {
    throw authError(400, 'INVALID_LOGIN', 'Username and password are required.');
  }

  const player = await playerModel.findByUsername(db, username);

  if (!player || !player.password) {
    throw authError(401, 'INVALID_CREDENTIALS', 'Username and password do not match.');
  }

  if (!player.active) {
    throw authError(403, 'ACCOUNT_INACTIVE', 'Your account is not active.');
  }

  const passwordResult = await verifyPassword(password, player.password);

  if (!passwordResult.valid) {
    throw authError(401, 'INVALID_CREDENTIALS', 'Username and password do not match.');
  }

  if (passwordResult.needsUpgrade) {
    const upgradedHash = await hashPassword(password);
    await playerModel.updatePassword(db, player.id, upgradedHash);
  }

  return publicPlayer(player);
}

export async function register(db, { username, password, repeatPassword, email = '' }) {
  validateRegistration({ username, password, repeatPassword, email });

  if (await playerModel.usernameExists(db, username)) {
    throw authError(409, 'USERNAME_TAKEN', 'Username already exists.');
  }

  const passwordHash = await hashPassword(password);
  let player;
  try {
    player = await playerModel.createPlayer(db, {
      username,
      password: passwordHash,
      email,
      active: true
    });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw authError(409, 'USERNAME_TAKEN', 'Username already exists.');
    }
    throw error;
  }

  return publicPlayer(player);
}

export async function logout(sessionStore, session) {
  if (session) {
    await sessionStore.destroy(session.id);
  }
}

export async function requestPasswordReset(db, { username, email, password, repeatPassword }) {
  if (!username || !email || !password) {
    throw authError(400, 'INVALID_PASSWORD_RESET', 'Username, email, and new password are required.');
  }

  if (password !== repeatPassword) {
    throw authError(400, 'PASSWORD_MISMATCH', 'Passwords do not match.');
  }

  if (!isValidEmail(email)) {
    throw authError(400, 'INVALID_EMAIL', 'Email is not a valid email address.');
  }

  const player = await findByUsernameAndEmail(db, username, email);

  if (!player) {
    throw authError(404, 'PLAYER_NOT_FOUND', 'Username and email do not match.');
  }

  const passwordHash = await hashPassword(password);
  const hash = crypto.createHash('sha256').update(`${email}:${passwordHash}:${Date.now()}`).digest('hex');
  await playerModel.updatePassword(db, player.id, passwordHash);
  await playerModel.setActivationHash(db, player.id, hash, false);

  return {
    activationHash: hash,
    mailConfigured: false
  };
}

export async function activate(db, hash) {
  if (!hash) {
    throw authError(400, 'INVALID_HASH', 'Activation hash is required.');
  }

  const activated = await playerModel.activateByHash(db, hash);

  if (!activated) {
    throw authError(404, 'HASH_NOT_FOUND', 'Activation hash was not found.');
  }

  return { activated: true };
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('base64url');
  const key = await scrypt(password, salt);
  return `${SCRYPT_PREFIX}$${salt}$${key}`;
}

export async function verifyPassword(password, storedPassword) {
  if (isScryptHash(storedPassword)) {
    const [, salt, key] = storedPassword.split('$');
    const candidate = await scrypt(password, salt);
    return {
      valid: safeEqual(candidate, key),
      needsUpgrade: false
    };
  }

  if (isLegacyMd5Hash(storedPassword)) {
    const legacy = crypto.createHash('md5').update(`${LEGACY_SALT}${password}`).digest('hex');
    return {
      valid: safeEqual(legacy, storedPassword),
      needsUpgrade: true
    };
  }

  return {
    valid: false,
    needsUpgrade: false
  };
}

export function publicPlayer(player) {
  if (!player) {
    return null;
  }

  return {
    id: player.id,
    username: player.username,
    email: player.email || '',
    rating: player.rating,
    active: player.active,
    facebook: Boolean(player.facebookId)
  };
}

function validateRegistration({ username, password, repeatPassword, email }) {
  if (!username || !password) {
    throw authError(400, 'INVALID_REGISTRATION', 'Username and password are required.');
  }

  if (username.length > 255) {
    throw authError(400, 'USERNAME_TOO_LONG', 'Username can have max 255 characters.');
  }

  if (password !== repeatPassword) {
    throw authError(400, 'PASSWORD_MISMATCH', 'Passwords do not match.');
  }

  if (email && !isValidEmail(email)) {
    throw authError(400, 'INVALID_EMAIL', 'Email is not a valid email address.');
  }
}

async function findByUsernameAndEmail(db, username, email) {
  const player = await playerModel.findByUsername(db, username);

  if (!player || player.email !== email) {
    return null;
  }

  return player;
}

function isScryptHash(value) {
  return typeof value === 'string' && value.startsWith(`${SCRYPT_PREFIX}$`);
}

function isLegacyMd5Hash(value) {
  return typeof value === 'string' && /^[a-f0-9]{32}$/i.test(value);
}

function scrypt(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEY_LENGTH, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(derivedKey.toString('base64url'));
    });
  });
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}
