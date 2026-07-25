import { StringDecoder } from 'node:string_decoder';
import { parse as parseFormBody } from 'node:querystring';
import { appError } from '../core/errors.js';

const DEFAULT_LIMIT = 1024 * 1024;

export function parseBody(req, options = {}) {
  const limit = options.limit || DEFAULT_LIMIT;

  return new Promise((resolve, reject) => {
    let size = 0;
    const decoder = new StringDecoder('utf8');
    let raw = '';

    req.on('data', (chunk) => {
      size += chunk.length;

      if (size > limit) {
        reject(appError(413, 'BODY_TOO_LARGE', 'Request body is too large.'));
        req.destroy();
        return;
      }

      raw += decoder.write(chunk);
    });

    req.on('end', () => {
      raw += decoder.end();

      if (!raw) {
        resolve({});
        return;
      }

      const contentType = (req.headers['content-type'] || '').split(';')[0].trim();

      try {
        if (contentType === 'application/json') {
          resolve(JSON.parse(raw));
          return;
        }

        if (contentType === 'application/x-www-form-urlencoded') {
          resolve(parseFormBody(raw));
          return;
        }

        resolve({ raw });
      } catch (error) {
        reject(appError(400, 'INVALID_BODY', 'Request body could not be parsed.'));
      }
    });

    req.on('error', reject);
  });
}
