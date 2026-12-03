const API = 'http://127.0.0.1:8000';
const USER = 1;

const call = async (path, { method = 'GET', body, timeout = 10000 } = {}) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`${API}${path}`, {
      method,
      signal: ctrl.signal,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`${method} ${path} failed with ${res.status}`);
    return res.status === 204 ? null : res.json();
  } finally {
    clearTimeout(timer);
  }
};

const api = {
  health:        ()               => call('/health', { timeout: 1500 }),
  search:        (q, signal)      => fetch(`${API}/games/search?q=${encodeURIComponent(q)}`, { signal }).then((r) => (r.ok ? r.json() : [])),
  details:       (igdbId)         => call(`/games/${igdbId}/details`, { timeout: 15000 }),

  getGames:      ()               => call(`/users/${USER}/games`),
  addGame:       (data)           => call(`/users/${USER}/games`, { method: 'POST', body: data }),
  updateGame:    (id, data)       => call(`/users/${USER}/games/${id}`, { method: 'PATCH', body: data }),
  deleteGame:    (id)             => call(`/users/${USER}/games/${id}`, { method: 'DELETE' }),
  setGameLists:  (id, ids)        => call(`/users/${USER}/games/${id}/categories`, { method: 'PUT', body: { category_ids: ids } }),
  fillMeta:      ()               => call(`/users/${USER}/games/fill-meta`, { method: 'POST', timeout: 30000 }),

  getLists:      ()               => call(`/users/${USER}/categories`),
  addList:       (id, label)      => call(`/users/${USER}/categories`, { method: 'POST', body: { id, label } }),
  renameList:    (id, label)      => call(`/users/${USER}/categories/${id}`, { method: 'PATCH', body: { label } }),
  deleteList:    (id)             => call(`/users/${USER}/categories/${id}`, { method: 'DELETE' }),
};

export default api;
