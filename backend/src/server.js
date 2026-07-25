import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPool } from './config/db.js';
import { sendError } from './http/response.js';
import { createStaticFileHandler } from './http/static.js';
import { createRouter } from './routes/router.js';
import { SessionStore } from './sessions/sessionStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_DIR = path.resolve(__dirname, '..');
const REPO_DIR = path.resolve(BACKEND_DIR, '..');

export function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  const env = {};
  const contents = fs.readFileSync(filePath, 'utf8');

  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const index = trimmed.indexOf('=');

    if (index === -1) {
      continue;
    }

    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();

    if (key) {
      env[key] = unquoteEnvValue(value);
    }
  }

  return env;
}

function unquoteEnvValue(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}

export function createConfig() {
  return {
    ...loadEnv(path.join(BACKEND_DIR, '.env')),
    ...process.env
  };
}

export function createApp(config) {
  const db = createPool(config);
  const sessionStore = new SessionStore(db, {
    ttlSeconds: Number(config.SESSION_TTL_SECONDS || 60 * 60 * 24 * 30)
  });
  const serveFrontend = createStaticFileHandler(path.join(REPO_DIR, 'frontend'));
  const serveShared = createStaticFileHandler(path.join(REPO_DIR, 'shared'));
  const serveStatic = (req, res, pathname) => pathname.startsWith('/shared/')
    ? serveShared(req, res, pathname.slice('/shared'.length))
    : serveFrontend(req, res, pathname);
  const router = createRouter({
    config,
    db,
    sessionStore,
    serveStatic
  });

  return {
    db,
    router,
    sessionStore
  };
}

export function start() {
  const config = createConfig();
  const port = Number(config.PORT || 8080);
  const app = createApp(config);

  const server = http.createServer(async (req, res) => {
    try {
      await app.router.handle(req, res);
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }

      const status = error.status || 500;
      const code = error.code || 'INTERNAL_ERROR';
      const message = status === 500 ? 'Unexpected server error.' : error.message;
      sendError(res, status, code, message);
    }
  });

  server.listen(port, () => {
    process.stdout.write(`Triturn server listening on http://localhost:${port}\n`);
  });

  return server;
}

if (process.argv[1] === __filename) {
  start();
}
