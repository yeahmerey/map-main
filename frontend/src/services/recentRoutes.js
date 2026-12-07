// Последние 10 маршрутов пользователя.
// Хранятся в Firestore (recentRoutes/{uid}) через API — история общая на всех устройствах.
// Если сервер недоступен или правила Firestore ещё не опубликованы, история живёт в браузере
// (localStorage), а при первой удачной загрузке переносится на сервер.

import { api } from './api';

const MAX = 10;
const localKey = (userId) => `campus.recentRoutes.${userId || 'anon'}`;

/** Только то, что нужно, чтобы построить маршрут снова. */
const slim = (p) => ({
  level: p.level,
  shapeId: p.shapeId ?? null,
  nodeId: p.nodeId ?? null,
  title: (p.title || '').slice(0, 200),
  short: (p.short || p.title || '').slice(0, 100),
});

const pointKey = (p) => `${p.level}:${p.shapeId ?? ''}:${p.nodeId ?? ''}`;
export const routeKey = (r) => `${pointKey(r.from)}>${pointKey(r.to)}`;

/** Список с новым маршрутом наверху (повтор поднимается, а не дублируется). */
export function withRoute(list, from, to) {
  const item = { from: slim(from), to: slim(to), at: Date.now() };
  const k = routeKey(item);
  return [item, ...list.filter((r) => routeKey(r) !== k)].slice(0, MAX);
}

export const withoutRoute = (list, r) => list.filter((x) => routeKey(x) !== routeKey(r));

function loadLocal(userId) {
  try {
    const list = JSON.parse(localStorage.getItem(localKey(userId)) || '[]');
    return Array.isArray(list) ? list.filter((r) => r && r.from && r.to) : [];
  } catch {
    return [];
  }
}

function saveLocal(userId, list) {
  try {
    if (list.length) localStorage.setItem(localKey(userId), JSON.stringify(list));
    else localStorage.removeItem(localKey(userId));
  } catch {
    // хранилище недоступно (приватный режим) — просто не запоминаем
  }
}

/** Загрузить историю. remote — true, если она хранится на сервере. */
export async function fetchRecent(userId) {
  const local = loadLocal(userId);
  try {
    let { items } = await api.history();
    if (local.length) {
      // перенос истории из браузера на сервер (один раз), серверные записи — первыми
      const seen = new Set(items.map(routeKey));
      items = [...items, ...local.filter((r) => !seen.has(routeKey(r)))].slice(0, MAX);
      items = (await api.saveHistory(items)).items;
      saveLocal(userId, []);
    }
    return { items, remote: true };
  } catch {
    return { items: local, remote: false };
  }
}

/** Сохранить историю. Возвращает, где она теперь хранится (remote). */
export async function saveRecent(userId, items, remote) {
  if (remote) {
    try {
      await api.saveHistory(items);
      return true;
    } catch {
      // сервер не принял — сохраняем в браузере, чтобы не потерять
    }
  }
  saveLocal(userId, items);
  return false;
}
