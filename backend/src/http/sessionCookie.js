import { serializeCookie } from './cookies.js';
import { signSessionId, verifySignedSessionId } from '../sessions/sessionStore.js';

export const SESSION_COOKIE_NAME = 'triturn_session';

export function getSessionIdFromCookies(cookies, config) {
  return verifySignedSessionId(cookies[SESSION_COOKIE_NAME], getSessionSecret(config));
}

export function setSessionCookie(res, sessionId, config) {
  res.setHeader('Set-Cookie', serializeCookie(
    SESSION_COOKIE_NAME,
    signSessionId(sessionId, getSessionSecret(config)),
    cookieOptions(config)
  ));
}

export function clearSessionCookie(res, config) {
  res.setHeader('Set-Cookie', serializeCookie(SESSION_COOKIE_NAME, '', {
    ...cookieOptions(config),
    maxAge: 0,
    expires: new Date(0)
  }));
}

export function getSessionSecret(config) {
  const secret = config.SESSION_SECRET || '';

  if (!secret || secret === 'change-me') {
    return 'development-session-secret';
  }

  return secret;
}

function cookieOptions(config) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.NODE_ENV === 'production',
    maxAge: Number(config.SESSION_TTL_SECONDS || 60 * 60 * 24 * 30)
  };
}
