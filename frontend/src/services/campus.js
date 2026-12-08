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
  // запас под дворы, входы и подписи улиц; axis — ось симметрии корпуса
  return { l: r.l - 80, t: r.t - 80, r: r.r + 80, b: r.b + 80, axis: campusAxis(floors) };
}

/** Контур корпуса: части здания со всех этажей, кроме текущего (рисуются бледно под этажом). */
export function campusGhost(floors, level, axis = null) {
  const out = [];
  for (const raw of floors) {
    if (raw.level === level) continue;
    // те же поправки, что и у самого этажа (ось, круги), чтобы контур совпадал с планами
    const f = straightFloor(raw, axis);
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

// ---------------------------------------------------------------- ровные стены

/** Прямоугольник по осям: [l, t, r, b] или null. */
function axisRect(s) {
  const p = s.points || [];
  if (p.length !== 8) return null;
  const xs = [p[0], p[2], p[4], p[6]], ys = [p[1], p[3], p[5], p[7]];
  const ux = new Set(xs), uy = new Set(ys);
  if (ux.size !== 2 || uy.size !== 2) return null;
  // соседние вершины должны отличаться ровно по одной оси
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    if ((xs[i] !== xs[j]) === (ys[i] !== ys[j])) return null;
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Близкие значения (ближе tol) сводятся к одному; стена здания важнее края комнаты. */
function snapper(values, tol) {
  const sorted = [...values].sort((a, b) => a.v - b.v);
  const map = new Map();
  let group = [];
  const flush = () => {
    if (!group.length) return;
    const wall = group.find((g) => g.wall);
    const rep = wall ? wall.v : Math.round(group.reduce((a, g) => a + g.v, 0) / group.length);
    for (const g of group) map.set(g.v, rep);
    group = [];
  };
  for (const g of sorted) {
    if (group.length && g.v - group[0].v > tol) flush();
    group.push(g);
  }
  flush();
  return (v) => map.get(v) ?? v;
}

// ---------------------------------------------------------------- круги и ось корпуса

/** Многоугольник, похожий на круг (ротонда): { cx, cy, r } или null. */
export function circleOf(s) {
  const pts = shapePts(s);
  if (pts.length < 16) return null;
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const rs = pts.map(([x, y]) => Math.hypot(x - cx, y - cy));
  const r = rs.reduce((a, v) => a + v, 0) / rs.length;
  if (r < 10 || rs.some((v) => Math.abs(v - r) > r * 0.06)) return null;
  return { cx, cy, r };
}

const circlePoints = ({ cx, cy, r }, n = 120) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push(+(cx + r * Math.cos(a)).toFixed(2), +(cy + r * Math.sin(a)).toFixed(2));
  }
  return out;
};

/** Ось симметрии корпуса — центр ротонды (по всем этажам). */
export function campusAxis(floors) {
  const xs = [];
  for (const f of floors) for (const s of f.shapes) {
    if (s.kind !== 'building') continue;
    const c = circleOf(s);
    if (c) xs.push(c.cx);
  }
  if (!xs.length) return null;
  xs.sort((a, b) => a - b);
  return Math.round(xs[Math.floor(xs.length / 2)]);
}

/**
 * Центральная часть корпуса — по оси: блоки, ротонда и всё, что в них (комнаты, точки графа),
 * сдвигаются на свою поправку, чтобы центр был симметричным. move(x, y) — та же поправка
 * для линии маршрута, которая приходит с сервера в исходных координатах.
 */
function centerOnAxis(f, axis) {
  const moves = [];
  const circles = [];
  for (const s of f.shapes) {
    if (s.kind !== 'building') continue;
    const c = circleOf(s);
    if (c) {
      circles.push({ s, c });
      if (Math.abs(c.cx - axis) <= 20) {
        moves.push({ id: s.id, dx: axis - c.cx, has: (x, y) => Math.hypot(x - c.cx, y - c.cy) <= c.r, area: Math.PI * c.r * c.r });
      }
      continue;
    }
    const r = axisRect(s);
    if (!r) continue;
    const cx = (r[0] + r[2]) / 2;
    if (Math.abs(cx - axis) > 16 || r[2] - r[0] > 520) continue;
    moves.push({
      id: s.id,
      rect: r,
      dx: axis - cx,
      has: (x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3],
      area: (r[2] - r[0]) * (r[3] - r[1]),
    });
  }
  if (!moves.length && !circles.length) return { f, move: null };
  moves.sort((a, b) => a.area - b.area);
  const dxAt = (x, y) => moves.find((m) => m.has(x, y))?.dx ?? 0;
  const own = new Map(moves.map((m) => [m.id, m.dx]));
  const shift = (pts, dx) => (dx ? pts.map((v, i) => (i % 2 ? v : +(v + dx).toFixed(2))) : pts);

  const shapes = f.shapes.map((s) => {
    const c = circleOf(s);
    if (own.has(s.id)) {
      const dx = own.get(s.id);
      if (c) return { ...s, points: circlePoints({ ...c, cx: c.cx + dx }) };
      return { ...s, points: shift(s.points, dx) };
    }
    if (s.kind === 'building') return c ? { ...s, points: circlePoints(c) } : s;
    const [x, y] = shapeCenter(s);
    const dx = dxAt(x, y);
    if (c) return { ...s, points: circlePoints({ ...c, cx: c.cx + dx }) };
    return dx ? { ...s, points: shift(s.points, dx) } : s;
  });

  // блок, не доходящий до ротонды пару десятков пикселей, — продолжаем до неё (без щели)
  for (const { c } of circles) {
    const cx = c.cx + (own.get(circles.find((q) => q.c === c).s.id) ?? 0);
    const top = c.cy - c.r, bottom = c.cy + c.r;
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      if (s.kind !== 'building') continue;
      const r = axisRect(s);
      if (!r || r[0] > cx || r[2] < cx) continue;
      if (r[3] < top && top - r[3] < 40) shapes[i] = { ...s, points: [r[0], r[1], r[2], r[1], r[2], top + 18, r[0], top + 18] };
      else if (r[1] > bottom && r[1] - bottom < 40) shapes[i] = { ...s, points: [r[0], bottom - 18, r[2], bottom - 18, r[2], r[3], r[0], r[3]] };
    }
  }

  const nodes = f.nodes.map((n) => {
    const dx = dxAt(n.x, n.y);
    return dx ? { ...n, x: n.x + dx } : n;
  });
  const move = (x, y) => [x + dxAt(x, y), y];
  return { f: { ...f, shapes, nodes }, move };
}

const median = (vs) => {
  const a = [...vs].sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
};

/**
 * Колонки комнат в крыле: вдоль каждой длинной стены комнаты одной колонки получают одну глубину
 * (край к коридору — по медиане, наружный край — к стене). Так коридор становится прямым,
 * а не «ступеньками», как было после срисовки со скриншотов. Сильно отличающиеся комнаты
 * (большие аудитории, ниши) и комнаты, которые накрыли бы лестницу или лифт, не трогаем.
 */
function alignColumns(shapes, nodes) {
  const shafts = nodes.filter((n) => isVertical(n.kind));
  const rects = shapes.map((s) => (s.kind === 'room' || s.kind === 'building' ? axisRect(s) : null));
  const out = [...shapes];
  const cur = [...rects];
  shapes.forEach((part, pi) => {
    const P = rects[pi];
    if (part.kind !== 'building' || !P) return;
    const w = P[2] - P[0], h = P[3] - P[1];
    const vertical = h >= w * 2.2;
    if (!vertical && w < h * 2.2) return;
    // a, b — поперёк крыла; глубина колонки меряется поперёк
    const [lo, hi] = vertical ? [0, 2] : [1, 3];
    const span = vertical ? w : h;
    const members = [];
    shapes.forEach((s, i) => {
      const r = cur[i];
      if (s.kind !== 'room' || !r) return;
      const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
      if (cx > P[0] && cx < P[2] && cy > P[1] && cy < P[3]) members.push(i);
    });
    const tol = Math.max(14, span * 0.16);
    for (const side of ['near', 'far']) {
      const wallAt = side === 'near' ? P[lo] : P[hi];
      // комнаты этой колонки: прилегают к стене и не доходят до другой
      const col = members.filter((i) => {
        const r = cur[i];
        return side === 'near'
          ? r[lo] - P[lo] <= span * 0.25 && r[hi] < P[lo] + span * 0.75
          : P[hi] - r[hi] <= span * 0.25 && r[lo] > P[lo] + span * 0.25;
      });
      if (col.length < 2) continue;
      const innerIdx = side === 'near' ? hi : lo;
      const outerIdx = side === 'near' ? lo : hi;
      const inner = median(col.map((i) => cur[i][innerIdx]));
      for (const i of col) {
        const r = cur[i];
        if (Math.abs(r[innerIdx] - inner) > tol || Math.abs(r[outerIdx] - wallAt) > tol) continue;
        const nr = [...r];
        nr[innerIdx] = inner;
        nr[outerIdx] = wallAt;
        if (nr[2] - nr[0] < 6 || nr[3] - nr[1] < 6) continue;
        const covers = (q, x, y) => x > q[0] + 2 && x < q[2] - 2 && y > q[1] + 2 && y < q[3] - 2;
        if (shafts.some((n) => covers(nr, n.x, n.y) && !covers(r, n.x, n.y))) continue;
        cur[i] = nr;
        out[i] = { ...shapes[i], points: [nr[0], nr[1], nr[2], nr[1], nr[2], nr[3], nr[0], nr[3]] };
      }
    }
  });
  return out;
}

const straightCache = new WeakMap();

/**
 * Этаж для отрисовки с «ровными стенами»: планы срисованы со скриншотов, поэтому края комнат
 * и частей здания расходятся на пару пикселей (щели, ступеньки). Края ближе tol выравниваются
 * в одну линию — комнаты встают вплотную друг к другу и к стенам. Данные не меняются.
 */
export function straightFloor(raw, axis = null, tol = 5) {
  const hit = straightCache.get(raw);
  if (hit && hit.axis === axis) return hit.out;
  const centered = axis == null ? { f: raw, move: null } : centerOnAxis(raw, axis);
  const f = centered.f;
  const rects = new Map();
  const xs = [], ys = [];
  for (const s of f.shapes) {
    if (s.kind !== 'building' && s.kind !== 'room') continue;
    const r = axisRect(s);
    if (!r) continue;
    rects.set(s.id, r);
    const wall = s.kind === 'building';
    xs.push({ v: r[0], wall }, { v: r[2], wall });
    ys.push({ v: r[1], wall }, { v: r[3], wall });
  }
  const sx = snapper(xs, tol), sy = snapper(ys, tol);
  // части здания после выравнивания — к их стенам прижимаем комнаты, стоящие почти вплотную
  const walls = [];
  for (const s of f.shapes) {
    const r = s.kind === 'building' && rects.get(s.id);
    if (r) walls.push([sx(r[0]), sy(r[1]), sx(r[2]), sy(r[3])]);
  }
  const WALL_TOL = 12;
  const toWall = (v, axis, lo, hi) => {
    let best = v, bestD = WALL_TOL + 1;
    for (const w of walls) {
      // стена должна идти вдоль комнаты, а не где-то в другом крыле
      const [a, b] = axis === 'x' ? [w[1], w[3]] : [w[0], w[2]];
      if (Math.min(b, hi) - Math.max(a, lo) < (hi - lo) * 0.5) continue;
      for (const e of axis === 'x' ? [w[0], w[2]] : [w[1], w[3]]) {
        const d = Math.abs(e - v);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
    }
    return best;
  };
  const shapes = f.shapes.map((s) => {
    const r = rects.get(s.id);
    if (!r) return s;
    let [l, t, rr, b] = [sx(r[0]), sy(r[1]), sx(r[2]), sy(r[3])];
    if (s.kind === 'room') {
      const nl = toWall(l, 'x', t, b), nr = toWall(rr, 'x', t, b);
      const nt = toWall(t, 'y', l, rr), nb = toWall(b, 'y', l, rr);
      // прижимаем, только если комната не сжимается заметно
      if (nr - nl >= (rr - l) * 0.7) [l, rr] = [nl, nr];
      if (nb - nt >= (b - t) * 0.7) [t, b] = [nt, nb];
    }
    if (rr - l < 3 || b - t < 3) return s; // узкую комнату не схлопываем
    return { ...s, points: [l, t, rr, t, rr, b, l, b] };
  });
  const out = { ...f, shapes: alignColumns(shapes, f.nodes), move: centered.move };
  straightCache.set(raw, { axis, out });
  return out;
}
