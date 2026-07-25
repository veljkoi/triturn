import fs from 'node:fs';
import path from 'node:path';

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
};

export function createStaticFileHandler(rootDir) {
  const root = path.resolve(rootDir);

  return async function serveStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return false;
    }

    const decodedPath = decodePath(pathname);

    if (decodedPath === null) {
      return false;
    }

    const relativePath = decodedPath === '/' ? '/index.html' : decodedPath;
    const filePath = path.resolve(root, `.${relativePath}`);

    if (!filePath.startsWith(`${root}${path.sep}`) && filePath !== root) {
      return false;
    }

    let stats;

    try {
      stats = await fs.promises.stat(filePath);
    } catch (error) {
      return false;
    }

    if (!stats.isFile()) {
      return false;
    }

    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size
    });

    if (req.method === 'HEAD') {
      res.end();
      return true;
    }

    await streamFile(filePath, res);
    return true;
  };
}

function decodePath(pathname) {
  try {
    return decodeURIComponent(pathname);
  } catch (error) {
    return null;
  }
}

function streamFile(filePath, res) {
  return new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath);

    stream.on('error', (error) => {
      if (!res.headersSent) {
        res.writeHead(500);
      }

      res.end();
      reject(error);
    });

    res.on('finish', resolve);
    stream.pipe(res);
  });
}
