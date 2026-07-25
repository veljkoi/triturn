import { URL } from 'node:url';
import * as authController from '../controllers/authController.js';
import * as gameController from '../controllers/gameController.js';
import * as gameDataController from '../controllers/gameDataController.js';
import * as playerController from '../controllers/playerController.js';
import { parseBody } from '../http/body.js';
import { parseCookies } from '../http/cookies.js';
import { getSessionIdFromCookies } from '../http/sessionCookie.js';
import { sendOk, sendError, methodNotAllowed } from '../http/response.js';

export function createRouter(options) {
  const routes = [];
  const serveStatic = options.serveStatic;

  addRoute('GET', '/api/health', async (context) => {
    const database = await getDatabaseStatus(context.db);

    sendOk(context.res, {
      status: 'ok',
      database
    });
  });

  addRoute('GET', '/api/session', authController.getSession);
  addRoute('POST', '/api/auth/login', authController.login);
  addRoute('POST', '/api/auth/logout', authController.logout);
  addRoute('POST', '/api/auth/register', authController.register);
  addRoute('POST', '/api/auth/password-reset', authController.passwordReset);
  addRoute('GET', '/api/auth/activate', authController.activate);
  addRoute('POST', '/api/auth/facebook', authController.facebook);

  addRoute('GET', '/api/player/levels', playerController.getLevels);
  addRoute('GET', '/api/player/profile', playerController.getProfile);
  addRoute('PUT', '/api/player/profile', playerController.updateProfile);

  addRoute('POST', '/api/game/start', gameController.start);
  addRoute('POST', '/api/game/move', gameController.move);
  addRoute('POST', '/api/game/timeout', gameController.timeout);
  addRoute('POST', '/api/game/save', gameController.save);
  addRoute('POST', '/api/game/quit', gameController.quit);
  addRoute('POST', '/api/game/clear-current-game', gameController.clearCurrentGame);
  addRoute('DELETE', '/api/game/current', gameController.clearCurrentGame);

  addRoute('GET', '/api/standings', gameDataController.standings);
  addRoute('GET', '/api/player/history', gameDataController.history);
  addRoute('GET', '/api/player/replay', gameDataController.replay);
  addRoute('GET', '/api/demo/random', gameDataController.randomDemo);

  return {
    handle
  };

  function addRoute(method, pathname, handler) {
    routes.push({ method, pathname, handler });
  }

  async function handle(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const matchingPathRoutes = routes.filter((route) => route.pathname === url.pathname);
    const route = matchingPathRoutes.find((candidate) => candidate.method === req.method);

    if (route) {
      const cookies = parseCookies(req.headers.cookie);
      const session = await loadSession(cookies);
      const context = {
        req,
        res,
        url,
        db: options.db,
        config: options.config,
        sessionStore: options.sessionStore,
        cookies,
        session,
        body: {}
      };

      if (hasRequestBody(req)) {
        context.body = await parseBody(req);
      }

      await route.handler(context);
      return;
    }

    if (matchingPathRoutes.length > 0) {
      methodNotAllowed(res, matchingPathRoutes.map((candidate) => candidate.method));
      return;
    }

    const served = await serveStatic(req, res, url.pathname);

    if (!served) {
      sendError(res, 404, 'NOT_FOUND', 'Resource not found.');
    }
  }

  async function loadSession(cookies) {
    const sessionId = getSessionIdFromCookies(cookies, options.config);

    if (!sessionId) {
      return null;
    }

    return options.sessionStore.get(sessionId);
  }
}

async function getDatabaseStatus(db) {
  try {
    await db.query('SELECT 1');
    return 'ok';
  } catch (error) {
    return 'unavailable';
  }
}

function hasRequestBody(req) {
  return req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH';
}
