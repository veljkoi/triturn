export async function apiGet(path) {
  return request(path, { method: 'GET' });
}

export async function apiPost(path, body = {}) {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

export async function apiPut(path, body = {}) {
  return request(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

async function request(path, options) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options
  });

  if (response.status === 204) {
    return null;
  }

  const payload = await response.json();

  if (!response.ok || payload?.ok === false) {
    const error = new Error(payload?.error?.message || 'Request failed.');
    error.status = response.status;
    error.code = payload?.error?.code || 'REQUEST_FAILED';
    throw error;
  }

  return payload.data;
}
