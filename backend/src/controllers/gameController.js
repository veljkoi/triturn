import * as gameService from '../services/gameService.js';
import { setSessionCookie } from '../http/sessionCookie.js';
import { sendNoContent, sendOk } from '../http/response.js';

export async function start(context) {
  await ensureSession(context);
  const game = await gameService.startGame(context.db, context.session, context.body);
  await context.sessionStore.save(context.session);

  sendOk(context.res, game, 201);
}

export async function move(context) {
  const result = gameService.move(context.session, readPlayerState(context.body));
  await context.sessionStore.save(context.session);

  sendOk(context.res, result);
}

export async function timeout(context) {
  const result = gameService.timeout(context.session);
  await context.sessionStore.save(context.session);

  sendOk(context.res, result);
}

export async function save(context) {
  const result = await gameService.saveGame(context.db, context.session, {
    validate: context.body.validate,
    playerState: readPlayerState(context.body)
  });
  await context.sessionStore.save(context.session);

  sendOk(context.res, result);
}

export async function quit(context) {
  const result = await gameService.quitGame(context.db, context.session);
  await context.sessionStore.save(context.session);

  sendOk(context.res, result);
}

export async function clearCurrentGame(context) {
  if (!context.session) {
    sendNoContent(context.res);
    return;
  }

  await gameService.clearCurrentGame(context.db, context.session);
  await context.sessionStore.save(context.session);

  sendNoContent(context.res);
}

async function ensureSession(context) {
  if (context.session) {
    return;
  }

  context.session = await context.sessionStore.create();
  setSessionCookie(context.res, context.session.id, context.config);
}

function readPlayerState(body) {
  if (Array.isArray(body?.player)) {
    return body.player;
  }

  if (Array.isArray(body?.playerState)) {
    return body.playerState;
  }

  return [];
}
