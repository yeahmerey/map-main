// Запросы к FastAPI. Каждый запрос несёт ID-токен Firebase (или почту демо-пользователя).

export class ApiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// Где API: по умолчанию тот же сайт (/api — nginx в Docker или прокси Vite).
// На Vercel фронтенд и бэкенд на разных доменах: VITE_API_URL=https://<сервис>.onrender.com
const API_BASE = `${(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')}/api`;

let credentials = async () => ({});

/** Откуда брать заголовки входа: задаёт AuthContext. */
export function setCredentials(fn) {
  credentials = fn;
}

async function request(method, path, body) {
  const headers = { ...(await credentials()) };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let r;
  try {
    r = await fetch(`${API_BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('unavailable: нет соединения с сервером', 'unavailable', 0);
  }
  if (r.status === 204) return null;
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = data?.message || (typeof data?.detail === 'string' ? data.detail : null) || `Ошибка ${r.status}`;
    throw new ApiError(msg, data?.code || (r.status >= 500 ? 'unavailable' : 'internal'), r.status);
  }
  return data;
}

export const api = {
  config: () => request('GET', '/config'),
  me: (name) => request('POST', '/me', { name: name || '' }),

  campus: () => request('GET', '/campus'),
  saveFloor: (floor) => request('PUT', `/floors/${floor.level}`, floor),
  importSeed: () => request('POST', '/floors/import-seed'),
  checkFloor: (floor) => request('POST', '/floors/check', floor),
  saveStaff: (staff) => request('PUT', `/staff/${encodeURIComponent(staff.id)}`, staff),
  deleteStaff: (id) => request('DELETE', `/staff/${encodeURIComponent(id)}`),

  route: (from, to, toTitle) => request('POST', '/route', { from, to, toTitle }),
  search: (q, signal) => requestWithSignal(`/search?q=${encodeURIComponent(q)}`, signal),
  byCategory: (category, signal) => requestWithSignal(`/search?category=${encodeURIComponent(category)}`, signal),

  history: () => request('GET', '/history'),
  saveHistory: (items) => request('PUT', '/history', { items }),

  users: () => request('GET', '/users'),
  setRole: (uid, role) => request('PATCH', `/users/${encodeURIComponent(uid)}`, { role }),
};

async function requestWithSignal(path, signal) {
  const headers = await credentials();
  const r = await fetch(`${API_BASE}${path}`, { headers, signal });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(data?.message || `Ошибка ${r.status}`, data?.code || 'internal', r.status);
  return data;
}
