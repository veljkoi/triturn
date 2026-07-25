import * as authService from '../services/authService.js';
import { clearSessionCookie, setSessionCookie } from '../http/sessionCookie.js';
import { sendOk, sendNoContent } from '../http/response.js';

export async function getSession(context) {
  const player = await authService.getSessionPlayer(context.db, context.session);

  sendOk(context.res, {
    authenticated: Boolean(player),
    player
  });
}

export async function login(context) {
  const player = await authService.login(context.db, context.body);

  if (context.session) {
    await context.sessionStore.destroy(context.session.id);
  }

  const session = await context.sessionStore.create({ playerId: player.id });
  setSessionCookie(context.res, session.id, context.config);

  sendOk(context.res, {
    player
  }, 201);
}

export async function logout(context) {
  await authService.logout(context.sessionStore, context.session);
  clearSessionCookie(context.res, context.config);
  sendNoContent(context.res);
}

export async function register(context) {
  const player = await authService.register(context.db, context.body);
  const session = await context.sessionStore.create({ playerId: player.id });
  setSessionCookie(context.res, session.id, context.config);

  sendOk(context.res, {
    player
  }, 201);
}

export async function passwordReset(context) {
  const error = new Error('Password reset email is not configured in the Node migration yet.');
  error.status = 501;
  error.code = 'PASSWORD_RESET_NOT_CONFIGURED';
  throw error;
}

export async function activate(context) {
  const result = await authService.activate(context.db, context.url.searchParams.get('hash'));
  sendOk(context.res, result);
}

export async function facebook(context) {
  const error = new Error('Facebook login is not enabled in the Node migration yet.');
  error.status = 501;
  error.code = 'FACEBOOK_NOT_ENABLED';
  throw error;
}
