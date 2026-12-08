// Модель кампуса на клиенте: те же JSON-объекты, что приходят из API (и лежат в Firestore).
// Фигура: { id, kind, points: [x0, y0, x1, y1, ...], number, name, category, doorNodeId, description }.

export const CATEGORIES = [
  ['classroom', 'Аудитория'],
  ['lecture', 'Лекционный зал'],
  ['lab', 'Компьютерный класс / лаборатория'],
  ['office', 'Кабинет преподавателя'],
  ['dean', 'Деканат'],
  ['wc', 'Туалет'],
  ['wcMale', 'Мужской туалет'],
  ['wcFemale', 'Женский туалет'],
  ['food', 'Столовая'],
  ['coffee', 'Кофе / кафе'],
  ['water', 'Вода / кулер'],
  ['library', 'Библиотека'],
  ['coworking', 'Коворкинг'],
  ['medical', 'Медпункт'],
  ['hall', 'Зал / холл'],
  ['service', 'Служебное'],
  ['other', 'Другое'],
];

const LABELS = Object.fromEntries(CATEGORIES);

export const categoryLabel = (c) => LABELS[c] ?? LABELS.other;

export const isWc = (c) => c === 'wc' || c === 'wcMale' || c === 'wcFemale';

/** Подходит ли место под быстрый фильтр («Туалет» находит и мужские, и женские). */
export const categoryMatches = (c, filter) => (filter === 'wc' ? isWc(c) : c === filter);

export const NODE_KIND_LABELS = {
  corridor: 'Коридор',
  stairs: 'Лестница',
  elevator: 'Лифт',
  entrance: 'Вход / выход',
};

export const isVertical = (kind) => kind === 'stairs' || kind === 'elevator';

// ---------------------------------------------------------------- фигуры

export function shapePts(s) {
  const p = s.points || [];
  const out = [];
  for (let i = 0; i + 1 < p.length; i += 2) out.push([p[i], p[i + 1]]);
  return out;
}

export function flat(pts) {
  const out = [];
  for (const [x, y] of pts) out.push(x, y);
  return out;
}

export function shapeBounds(s) {
  const pts = shapePts(s);
  if (!pts.length) return { l: 0, t: 0, r: 0, b: 0 };
  let l = pts[0][0], t = pts[0][1], r = l, b = t;
  for (const [x, y] of pts) {
    l = Math.min(l, x);
    t = Math.min(t, y);
    r = Math.max(r, x);
    b = Math.max(b, y);
  }
  return { l, t, r, b };
}

/** Центр масс многоугольника, при вырожденной площади — центр рамки. */
export function shapeCenter(s) {
  const pts = shapePts(s);
  if (!pts.length) return [0, 0];
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const c = p[0] * q[1] - q[0] * p[1];
    a += c;
    cx += (p[0] + q[0]) * c;
    cy += (p[1] + q[1]) * c;
  }
  if (Math.abs(a) < 1e-6) {
    const b = shapeBounds(s);
    return [b.l + (b.r - b.l) / 2, b.t + (b.b - b.t) / 2];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

export function shapeContains(s, [px, py]) {
  const pts = shapePts(s);
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (a[1] > py !== b[1] > py && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export const isRoom = (s) => s.kind === 'room';

/** Как показывать место: «Аудитория 127», «Столовая», «Деканат ФИТ · 301». */
export function shapeTitle(s) {
  if (s.name && s.number) return `${s.name} · ${s.number}`;
  if (s.name) return s.name;
  if (s.number) return s.category === 'classroom' ? `Аудитория ${s.number}` : `${categoryLabel(s.category)} ${s.number}`;
  return categoryLabel(s.category);
}

/** Короткая подпись на самой карте. */
export const shapeLabel = (s) => (s.number ? s.number : s.name || '');

export function pathD(pts, close = true) {
  if (!pts.length) return '';
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) d += `L${pts[i][0]} ${pts[i][1]}`;
  return close ? d + 'Z' : d;
}

// ---------------------------------------------------------------- этажи

export const floorRooms = (f) => f.shapes.filter(isRoom);

export function floorNode(f, id) {
  if (id == null) return null;
  return f.nodes.find((n) => n.id === id) ?? null;
}

export function floorShape(f, id) {
  if (id == null) return null;
  return f.shapes.find((s) => s.id === id) ?? null;
}

/** Ближайшая точка графа — если у комнаты не указана дверь. */
export function nearestNode(f, [x, y], where) {
  let best = null, bestD = Infinity;
  for (const n of f.nodes) {
    if (where && !where(n)) continue;
    const d = (n.x - x) ** 2 + (n.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

/** Самое «верхнее» помещение в точке (комнаты поверх контура здания). */
export function hitShape(f, p, roomsOnly = true) {
  for (let i = f.shapes.length - 1; i >= 0; i--) {
    const s = f.shapes[i];
    if (roomsOnly && !isRoom(s)) continue;
    if (shapeContains(s, p)) return s;
  }
  return null;
}

export const cloneFloor = (f) => JSON.parse(JSON.stringify(f));

/** Название помещения с учётом деканата: «Деканат ШИТиИ · 264». */
export function placeTitle(s, office) {
  if (!office) return shapeTitle(s);
  return s.number ? `Деканат ${office.short} · ${s.number}` : `Деканат ${office.short}`;
}

/** Точка маршрута для помещения (office — деканат в этом помещении, если есть). */
export const pointForShape = (level, s, office = null) => ({
  level,
  shapeId: s.id,
  title: placeTitle(s, office),
  short: shapeLabel(s) || placeTitle(s, office),
});

/** Входы в здание (для «Я у входа»), в порядке этажей и точек. */
export function entrances(floors) {
  const out = [];
  for (const f of floors) for (const n of f.nodes) if (n.kind === 'entrance') out.push([f.level, n]);
  return out;
}

// ---------------------------------------------------------------- здание целиком

const union = (a, b) => (a ? { l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) } : b);

/**
 * Общая рамка всех этажей (с запасом под подписи улиц). Все этажи рисуются на одном холсте,
 * поэтому при переключении этажа карта остаётся на месте — как в 2GIS.
 */
export function campusFrame(floors) {
  let r = null;
  for (const f of floors) for (const s of f.shapes) if (s.points?.length >= 2) r = union(r, shapeBounds(s));
  if (!r) return null;
  return { l: r.l - 40, t: r.t - 40, r: r.r + 40, b: r.b + 40 };
}

/** Контур корпуса: части здания со всех этажей, кроме текущего (рисуются бледно под этажом). */
export function campusGhost(floors, level) {
  const out = [];
  for (const f of floors) {
    if (f.level === level) continue;
    for (const s of f.shapes) if (s.kind === 'building' && s.points?.length >= 3) out.push(pathD(shapePts(s)));
  }
  return [...new Set(out)];
}

/** Лестница или лифт под пальцем (radius — в координатах холста). */
export function hitShaft(f, [x, y], radius = 16) {
  let best = null, bestD = radius * radius;
  for (const n of f.nodes) {
    if (!isVertical(n.kind) || !n.verticalId) continue;
    const d = (n.x - x) ** 2 + (n.y - y) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

/** На каких этажах есть эта лестница / лифт (одинаковый verticalId = одна шахта). */
export function shaftLevels(floors, kind, verticalId) {
  return floors
    .filter((f) => f.nodes.some((n) => n.kind === kind && n.verticalId === verticalId))
    .map((f) => f.level)
    .sort((a, b) => a - b);
}

/** Узел этой шахты на этаже. */
export const shaftNode = (f, kind, verticalId) =>
  f?.nodes.find((n) => n.kind === kind && n.verticalId === verticalId) ?? null;
