export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);

  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

export function sendOk(res, data = {}, status = 200) {
  sendJson(res, status, {
    ok: true,
    data
  });
}

export function sendNoContent(res) {
  res.writeHead(204, {
    'Cache-Control': 'no-store'
  });
  res.end();
}

export function sendError(res, status, code, message) {
  sendJson(res, status, {
    ok: false,
    error: {
      code,
      message
    }
  });
}

export function methodNotAllowed(res, allowedMethods) {
  res.setHeader('Allow', allowedMethods.join(', '));
  sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
}
