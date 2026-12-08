import { memo, useMemo } from 'react';
import {
  floorNode,
  floorRooms,
  floorShape,
  pathD,
  shapeBounds,
  shapeCenter,
  shapeContains,
  shapeLabel,
  shapePts,
  straightFloor,
} from '../../services/campus';
import { categoryIcon, categoryTint, showsIcon, withAlpha } from '../../services/categoryStyle';
import { FONT, textWidth } from '../../services/textMeasure';

/** Общий контур главного корпуса на холсте (все этажи) — для подписей улиц. */
const CAMPUS_FOOTPRINT = { l: 58, t: 48, r: 1104, b: 1140 };

const DEEP_ORANGE = '#FF5722';
const RED = '#F44336';
const GREEN = '#2E9D57';
// высота строки текста Onest относительно размера шрифта
const LINE = 1.276;

function IconGlyph({ icon, x, y, size, color }) {
  return (
    <text
      x={x}
      y={y}
      fontFamily={icon[1] ? 'Material Icons Outlined' : 'Material Icons'}
      fontSize={size}
      fill={color}
      textAnchor="middle"
      dominantBaseline="central"
      style={{ fontFeatureSettings: "'liga'" }}
    >
      {icon[0]}
    </text>
  );
}

/** Подписи улиц с четырёх сторон (ориентация как на эвакуационных планах КБТУ). */
function Streets({ b, dark, gap = 26 }) {
  const color = dark ? '#8FA3BF' : '#6B7A90';
  const line = withAlpha(color, 0.35);
  const fs = 22;
  const h = fs * LINE;
  const cx = b.l + (b.r - b.l) / 2;
  const cy = b.t + (b.b - b.t) / 2;
  const txt = { fill: color, fontSize: fs, fontWeight: 600, letterSpacing: 1.5, fontFamily: FONT };
  return (
    <g>
      {/* север — ул. Казыбек би */}
      <line x1={b.l} y1={b.t - gap + 4} x2={b.r} y2={b.t - gap + 4} stroke={line} strokeWidth={2} />
      <text x={cx} y={b.t - gap - h / 2} textAnchor="middle" dominantBaseline="central" style={txt}>
        ул. Казыбек би
      </text>
      {/* юг — ул. Толе би */}
      <line x1={b.l} y1={b.b + gap - 4} x2={b.r} y2={b.b + gap - 4} stroke={line} strokeWidth={2} />
      <text x={cx} y={b.b + gap + h / 2} textAnchor="middle" dominantBaseline="central" style={txt}>
        ул. Толе би
      </text>
      {/* запад — ул. Абылай хана */}
      <line x1={b.l - gap + 4} y1={b.t} x2={b.l - gap + 4} y2={b.b} stroke={line} strokeWidth={2} />
      <text
        x={b.l - gap - h / 2}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        transform={`rotate(-90 ${b.l - gap - h / 2} ${cy})`}
        style={txt}
      >
        ул. Абылай хана
      </text>
      {/* восток — ул. Панфилова */}
      <line x1={b.r + gap - 4} y1={b.t} x2={b.r + gap - 4} y2={b.b} stroke={line} strokeWidth={2} />
      <text
        x={b.r + gap + h / 2}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        transform={`rotate(90 ${b.r + gap + h / 2} ${cy})`}
        style={txt}
      >
        ул. Панфилова
      </text>
    </g>
  );
}

// ---------------------------------------------------------------- вокруг корпуса

/** Дворы между крыльями и центральной частью (координаты холста, общие для всех этажей). */
const COURTYARDS = [
  { name: 'Двор «20 лет КБТУ»', kind: 'park', x: 309, y: 760, w: 116, h: 290 },
  { name: 'Японский сад', kind: 'japan', x: 838, y: 760, w: 116, h: 290 },
];

// детерминированный «случайный» разброс деревьев
const rnd = (i) => {
  const v = Math.sin(i * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

function Courtyard({ c, dark }) {
  const lawn = dark ? '#1C2E22' : '#E3F1DF';
  const edge = dark ? '#2D4A35' : '#C5E0BE';
  const tree = dark ? '#2F5A3B' : '#9FD09A';
  const crown = dark ? '#3D7049' : '#7CBF79';
  const path = dark ? '#2A2833' : '#FFFFFF';
  const water = dark ? '#1F3A55' : '#CFE6FA';
  const label = dark ? '#8FB89A' : '#4E7D57';
  const l = c.x - c.w / 2, t = c.y - c.h / 2;
  const trees = [];
  if (c.kind === 'park') {
    // аллея: дорожка по центру и два ряда деревьев
    for (let i = 0; i < 5; i++) {
      const y = t + 38 + i * ((c.h - 76) / 4);
      trees.push([c.x - 30, y, 15], [c.x + 30, y, 15]);
    }
  } else {
    // японский сад: свободные группы небольших деревьев, пруд и камни-ступени
    for (let i = 0; i < 16; i++) {
      const y = t + 30 + rnd(i + 1) * (c.h - 60);
      if (Math.abs(y - c.y) < 34) continue;
      trees.push([c.x - 34 + rnd(i + 40) * 68, y, 7 + rnd(i + 80) * 6]);
    }
  }
  return (
    <g style={{ pointerEvents: 'none' }}>
      <rect x={l} y={t} width={c.w} height={c.h} rx={c.w / 2} fill={lawn} stroke={edge} strokeWidth={2} />
      {c.kind === 'park' ? (
        <line x1={c.x} y1={t + 14} x2={c.x} y2={t + c.h - 14} stroke={path} strokeWidth={8} strokeLinecap="round" />
      ) : (
        <g>
          <ellipse cx={c.x} cy={c.y} rx={30} ry={20} fill={water} />
          {[-48, -60, 48, 60].map((dy, i) => (
            <circle key={i} cx={c.x + (i % 2 ? 6 : -6)} cy={c.y + dy} r={4} fill={path} />
          ))}
        </g>
      )}
      {trees.map(([x, y, r], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={r} fill={tree} />
          <circle cx={x - r * 0.25} cy={y - r * 0.25} r={r * 0.55} fill={crown} />
        </g>
      ))}
      <text
        x={c.x}
        y={t - 16}
        textAnchor="middle"
        dominantBaseline="central"
        style={{ fontFamily: FONT, fontSize: 16, fontWeight: 650, fill: label }}
      >
        {c.name}
      </text>
    </g>
  );
}

/** Куда «наружу» смотрит вход: сторона, где точка рядом — вне здания, а с другой стороны — внутри. */
function outward(n, parts) {
  const inside = (x, y) => parts.some((s) => shapeContains(s, [x, y]));
  const d = 20;
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    if (!inside(n.x + dx * d, n.y + dy * d) && inside(n.x - dx * d, n.y - dy * d)) return [dx, dy];
  }
  return null;
}

function entranceText(n) {
  const name = (n.name || '').toLowerCase();
  if (name.includes('главн')) return 'Главный вход';
  if (name.includes('казыбек')) return 'Вход с Казыбек би';
  if (name.includes('двор')) return 'Выход во двор';
  return name.startsWith('выход') ? 'Выход' : 'Вход';
}

/**
 * Подпись входа снаружи здания. У главного входа (фасад на Толе би) — колоннада,
 * у входа с Казыбек би — крыльцо с колоннами и дорожка до улицы (streetY).
 */
function Entrance({ n, dir, dark, streetY }) {
  const color = dark ? '#8FA3BF' : '#6B7A90';
  const col = dark ? '#3A3846' : '#D9D6E2';
  const [dx, dy] = dir;
  const text = entranceText(n);
  const main = text === 'Главный вход';
  const north = text === 'Вход с Казыбек би';
  const porch = main ? { count: 10, step: 40, at: 20, line: 36 } : north ? { count: 4, step: 46, at: 30, line: 48 } : null;
  const off = main ? 54 : north ? 70 : 44;
  const x = n.x + dx * off, y = n.y + dy * off;
  const vertical = dx !== 0;
  const half = porch ? ((porch.count - 1) * porch.step) / 2 + 20 : 0;
  return (
    <g style={{ pointerEvents: 'none' }}>
      {porch && dy !== 0 && (
        <g>
          {north && streetY != null && (
            // дорожка от крыльца до улицы
            <line
              x1={n.x}
              y1={n.y + dy * 84}
              x2={n.x}
              y2={streetY}
              stroke={col}
              strokeWidth={3}
              strokeDasharray="10 9"
              strokeLinecap="round"
            />
          )}
          {Array.from({ length: porch.count }, (_, i) => {
            const cx = n.x + (i - (porch.count - 1) / 2) * porch.step;
            return north ? (
              <circle key={i} cx={cx} cy={n.y + dy * porch.at} r={8} fill={col} />
            ) : (
              <rect key={i} x={cx - 6} y={n.y + dy * porch.at - 6} width={12} height={12} rx={2} fill={col} />
            );
          })}
          <line x1={n.x - half} y1={n.y + dy * porch.line} x2={n.x + half} y2={n.y + dy * porch.line} stroke={col} strokeWidth={2} />
        </g>
      )}
      <IconGlyph icon={[dy > 0 ? 'north' : dy < 0 ? 'south' : dx > 0 ? 'west' : 'east', false]} x={n.x + dx * 25} y={n.y + dy * 25} size={15} color={GREEN} />
      <text
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="central"
        transform={vertical ? `rotate(${dx > 0 ? 90 : -90} ${x} ${y})` : undefined}
        style={{ fontFamily: FONT, fontSize: main || north ? 18 : 16, fontWeight: 700, fill: color, letterSpacing: 0.5 }}
      >
        {text}
      </text>
    </g>
  );
}

// ---------------------------------------------------------------- стены как на архитектурном плане

/**
 * Внешние стены (только те участки, за которыми улица или двор, без швов между частями здания)
 * и окна на них — короткие отметки через равные промежутки.
 */
function facade(buildings) {
  const inside = (x, y) => buildings.some((s) => shapeContains(s, [x, y]));
  const outer = (x, y, ux, uy) => inside(x - uy * 8, y + ux * 8) !== inside(x + uy * 8, y - ux * 8);
  const walls = [], windows = [];
  const STEP = 4;
  for (const s of buildings) {
    const pts = shapePts(s);
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1) continue;
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      // участки стены: подряд идущие наружные точки
      let from = null;
      for (let d = 0; d <= len; d += STEP) {
        const dd = Math.min(d, len);
        const ok = outer(x1 + ux * dd, y1 + uy * dd, ux, uy);
        if (ok && from == null) from = dd;
        if ((!ok || d + STEP > len) && from != null) {
          const to = ok ? len : dd;
          walls.push(`M${x1 + ux * from} ${y1 + uy * from}L${x1 + ux * to} ${y1 + uy * to}`);
          for (let w = from + 20; w < to - 14; w += 34) {
            const x = x1 + ux * w, y = y1 + uy * w;
            windows.push(`M${x - ux * 6} ${y - uy * 6}L${x + ux * 6} ${y + uy * 6}`);
          }
          from = null;
        }
      }
    }
  }
  return { walls: walls.join(''), windows: windows.join('') };
}

/** Дверной проём: разрыв в стене комнаты со стороны её двери (точки на коридоре). */
function doorGap(room, n) {
  const b = shapeBounds(room);
  const cand = [
    [Math.abs(n.x - b.l), 'v', b.l],
    [Math.abs(n.x - b.r), 'v', b.r],
    [Math.abs(n.y - b.t), 'h', b.t],
    [Math.abs(n.y - b.b), 'h', b.b],
  ].sort((p, q) => p[0] - q[0])[0];
  const [, dir, at] = cand;
  const half = 7;
  if (dir === 'v') {
    if (b.b - b.t < 2 * half + 8) return null;
    const y = Math.min(Math.max(n.y, b.t + half + 4), b.b - half - 4);
    return `M${at} ${y - half}L${at} ${y + half}`;
  }
  if (b.r - b.l < 2 * half + 8) return null;
  const x = Math.min(Math.max(n.x, b.l + half + 4), b.r - half - 4);
  return `M${x - half} ${at}L${x + half} ${at}`;
}

const PlanWalls = memo(function PlanWalls({ floor, dark }) {
  const wall = dark ? '#B9B5CC' : '#2A2833';
  const shadow = dark ? 'rgba(0,0,0,0.55)' : 'rgba(22,21,27,0.10)';
  const corridor = dark ? '#1B1A21' : '#FFFFFF';
  const roomBase = dark ? '#23222B' : '#F5F4F9';
  const glass = dark ? '#7FB2E5' : '#8EC2EE';
  // геометрия зависит только от этажа — считаем один раз, а не при каждом сдвиге карты
  const { rooms, parts, roomD, outerWalls, windows, gaps } = useMemo(() => {
    const buildings = floor.shapes.filter((s) => s.kind === 'building' && s.points.length >= 6);
    const rooms = floorRooms(floor);
    const { walls: outerWalls, windows } = facade(buildings);
    return {
      rooms,
      parts: floor.shapes.filter((s) => s.kind === 'building').map((s) => pathD(shapePts(s))),
      roomD: rooms.map((s) => pathD(shapePts(s))),
      outerWalls,
      windows,
      gaps: rooms
        .map((s) => {
          const n = floorNode(floor, s.doorNodeId);
          return n ? doorGap(s, n) : null;
        })
        .filter(Boolean)
        .join(''),
    };
  }, [floor]);
  return (
    <g>
      {/* тень — стены «стоят» над полом */}
      <g transform="translate(3 4)" opacity={1}>
        {parts.map((d, i) => (
          <path key={`s${i}`} d={d} fill="none" stroke={shadow} strokeWidth={9} strokeLinejoin="miter" />
        ))}
      </g>
      {parts.map((d, i) => (
        <path key={`w${i}`} d={d} fill="none" stroke={wall} strokeWidth={8} strokeLinejoin="miter" />
      ))}
      {parts.map((d, i) => (
        <path key={`f${i}`} d={d} fill={corridor} stroke={corridor} strokeWidth={1} />
      ))}
      {/* пол комнат чуть светлее/темнее коридора, с оттенком типа помещения */}
      {rooms.map((s, i) => (
        <g key={s.id}>
          <path d={roomD[i]} fill={roomBase} />
          <path d={roomD[i]} fill={withAlpha(categoryTint(s.category), dark ? 0.16 : 0.1)} />
        </g>
      ))}
      {/* внутренние стены одной сетью: общий край двух комнат — одна стена */}
      <path d={roomD.join('')} fill="none" stroke={wall} strokeWidth={3.5} strokeLinejoin="miter" strokeLinecap="square" />
      {gaps && <path d={gaps} fill="none" stroke={corridor} strokeWidth={5} strokeLinecap="butt" />}
      {/* фасад поверх комнат: стена полной толщины, окна по её центру */}
      {outerWalls && <path d={outerWalls} fill="none" stroke={wall} strokeWidth={8} strokeLinecap="butt" />}
      {windows && <path d={windows} fill="none" stroke={glass} strokeWidth={3} strokeLinecap="butt" />}
    </g>
  );
});

function RoomLabel({ s, wall, primary, highlighted }) {
  const b = shapeBounds(s);
  const [cx, cy] = shapeCenter(s);
  const w = b.r - b.l, h = b.b - b.t;
  if (showsIcon(s.category) && !s.number) {
    const size = Math.max(Math.min(Math.min(w, h) * 0.6, 26), 13);
    return <IconGlyph icon={categoryIcon(s.category)} x={cx} y={cy} size={size} color={categoryTint(s.category)} />;
  }
  const text = shapeLabel(s);
  if (!text) return null;
  const vertical = h > w * 1.5;
  const along = vertical ? h : w;
  const across = vertical ? w : h;
  const weight = highlighted ? 800 : 600;
  let fs = Math.min(across * 0.55, 15);
  for (let i = 0; i < 6; i++) {
    if (textWidth(text, fs, weight) <= along * 0.9) break;
    fs *= 0.85;
  }
  if (fs < 4) return null;
  return (
    <text
      x={cx}
      y={cy}
      textAnchor="middle"
      dominantBaseline="central"
      transform={vertical ? `rotate(-90 ${cx} ${cy})` : undefined}
      style={{ fontFamily: FONT, fontSize: fs, fontWeight: weight, fill: highlighted ? primary : withAlpha(wall, 0.85) }}
    >
      {text}
    </text>
  );
}

const NODE_STYLE = {
  stairs: [['stairs', false], '#2E7D32'],
  elevator: [['elevator', false], '#1565C0'],
  entrance: [['door_front', false], GREEN],
};

function Badge({ p, icon, arrow, text, color, fg }) {
  const w = 48 + textWidth(text, 14, 800) + 12;
  const x = p[0] - w / 2, y = p[1] - 30 - 15;
  return (
    <g>
      <rect x={x - 2} y={y - 2} width={w + 4} height={34} rx={17} fill="#fff" />
      <rect x={x} y={y} width={w} height={30} rx={15} fill={color} />
      <IconGlyph icon={[icon, false]} x={x + 17} y={y + 15} size={17} color={fg} />
      <IconGlyph icon={[arrow, false]} x={x + 37} y={y + 15} size={16} color={fg} />
      <text x={x + 48} y={y + 15} dominantBaseline="central" style={{ fontFamily: FONT, fontSize: 14, fontWeight: 800, fill: fg }}>
        {text}
      </text>
    </g>
  );
}

function Pin({ p, letter, color }) {
  return (
    <g>
      <circle cx={p[0]} cy={p[1]} r={17} fill="#fff" />
      <circle cx={p[0]} cy={p[1]} r={14} fill={color} />
      <text
        x={p[0]}
        y={p[1]}
        textAnchor="middle"
        dominantBaseline="central"
        style={{ fontFamily: FONT, fontSize: 15, fontWeight: 800, fill: '#fff' }}
      >
        {letter}
      </text>
    </g>
  );
}

/**
 * План этажа в SVG (координаты холста). overlay: { highlight, route, startPoint, endPoint,
 * showNodes, showEdges, selectedNodeId, draft, draftClosed }.
 */
/** Маршрут приходит с сервера в исходных координатах — сдвигаем его вместе с центром корпуса. */
function useMovedOverlay(overlay, move) {
  return useMemo(() => {
    if (!move) return overlay;
    const mp = (p) => (p ? move(p[0], p[1]) : p);
    return {
      ...overlay,
      route: overlay.route ? { ...overlay.route, points: overlay.route.points.map(mp) } : overlay.route,
      startPoint: mp(overlay.startPoint),
      endPoint: mp(overlay.endPoint),
    };
  }, [overlay, move]);
}

export const FloorLayer = memo(function FloorLayer({ floor: raw, overlay: rawOverlay, colors, dark, site = null }) {
  // на карте (site — общая рамка с осью корпуса) — «ровные стены», центр по оси и двор вокруг;
  // в редакторе — исходная геометрия
  const floor = site ? straightFloor(raw, site.axis ?? null) : raw;
  const overlay = useMovedOverlay(rawOverlay, floor.move);
  const wall = dark ? '#E9E7F0' : '#16151B';
  const floorFill = dark ? '#1B1A21' : '#FFFFFF';
  const primary = colors.primary;

  // 1. Здание: сначала обводим каждую часть толстой стеной, потом заливаем полом —
  // внутренние швы закрываются, а снаружи (и вокруг дворов) остаётся стена.
  const parts = floor.shapes.filter((s) => s.kind === 'building').map((s) => pathD(shapePts(s)));

  // 1b. Улицы — по общему контуру корпуса (а не этажа).
  let bounds = { l: 0, t: 0, r: 0, b: 0 };
  const buildingShapes = floor.shapes.filter((s) => s.kind === 'building' && s.points.length >= 2);
  if (buildingShapes.length) {
    const bs = buildingShapes.map(shapeBounds);
    bounds = bs.reduce((a, c) => ({ l: Math.min(a.l, c.l), t: Math.min(a.t, c.t), r: Math.max(a.r, c.r), b: Math.max(a.b, c.b) }));
  }
  const sb = {
    l: Math.min(bounds.l, CAMPUS_FOOTPRINT.l),
    t: Math.min(bounds.t, CAMPUS_FOOTPRINT.t),
    r: Math.max(bounds.r, CAMPUS_FOOTPRINT.r),
    b: Math.max(bounds.b, CAMPUS_FOOTPRINT.b),
  };

  const rooms = floorRooms(floor);
  const hl = floorShape(floor, overlay.highlight);
  const r = overlay.route;

  const buildings = floor.shapes.filter((s) => s.kind === 'building' && s.points.length >= 6);
  const doors = site
    ? floor.nodes
        .filter((n) => n.kind === 'entrance')
        .map((n) => ({ n, dir: outward(n, buildings) }))
        .filter((e) => e.dir)
    : [];

  return (
    <g>
      {site && COURTYARDS.map((c) => <Courtyard key={c.name} c={c} dark={dark} />)}
      {site ? (
        <PlanWalls floor={floor} dark={dark} />
      ) : (
        <g>
          {parts.map((d, i) => (
            <path key={`w${i}`} d={d} fill="none" stroke={wall} strokeWidth={13} strokeLinejoin="miter" />
          ))}
          {parts.map((d, i) => (
            <path key={`f${i}`} d={d} fill={floorFill} stroke={floorFill} strokeWidth={2} />
          ))}
          {/* 2. Помещения */}
          {rooms.map((s) => (
            <path
              key={s.id}
              d={pathD(shapePts(s))}
              fill={withAlpha(categoryTint(s.category), dark ? 0.22 : 0.16)}
              stroke={withAlpha(wall, 0.55)}
              strokeWidth={1.4}
            />
          ))}
        </g>
      )}
      <Streets b={sb} dark={dark} gap={site ? 60 : 26} />

      {/* 4. Выбранное место */}
      {hl && <path d={pathD(shapePts(hl))} fill={withAlpha(primary, 0.35)} stroke={primary} strokeWidth={3} />}

      {/* 5. Подписи */}
      {rooms.map((s) => (
        <RoomLabel key={`l${s.id}`} s={s} wall={wall} primary={primary} highlighted={s.id === overlay.highlight} />
      ))}

      {/* 6. Лестницы, лифты, входы */}
      {floor.nodes.map((n) => {
        const st = NODE_STYLE[n.kind];
        if (!st) return null;
        return (
          <g key={`n${n.id}`}>
            <circle cx={n.x} cy={n.y} r={11} fill={st[1]} />
            <IconGlyph icon={st[0]} x={n.x} y={n.y} size={15} color="#fff" />
          </g>
        );
      })}

      {doors.map(({ n, dir }) => (
        <Entrance
          key={`d${n.id}`}
          n={n}
          dir={dir}
          dark={dark}
          streetY={dir[1] < 0 ? sb.t - 56 : dir[1] > 0 ? sb.b + 56 : null}
        />
      ))}

      {/* 6b. Выбранная лестница / лифт */}
      {(() => {
        const n = floorNode(floor, overlay.ringNode);
        if (!n) return null;
        return (
          <g style={{ pointerEvents: 'none' }}>
            <circle cx={n.x} cy={n.y} r={20} fill={withAlpha(primary, 0.18)} stroke={primary} strokeWidth={3} />
            <circle className="shaft-pulse" cx={n.x} cy={n.y} r={20} fill="none" stroke={primary} strokeWidth={2} />
          </g>
        );
      })()}

      {/* 7. Редактор: граф */}
      {overlay.showEdges &&
        floor.edges.map((e, i) => {
          const a = floorNode(floor, e.a), b = floorNode(floor, e.b);
          if (!a || !b) return null;
          return <line key={`e${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={withAlpha(DEEP_ORANGE, 0.8)} strokeWidth={2.5} />;
        })}
      {overlay.showNodes &&
        floor.nodes.map((n) => {
          const sel = n.id === overlay.selectedNodeId;
          return (
            <circle key={`g${n.id}`} cx={n.x} cy={n.y} r={sel ? 8 : 5} fill={sel ? RED : DEEP_ORANGE} stroke="#fff" strokeWidth={1.5} />
          );
        })}
      {overlay.draft?.length > 0 && (
        <g>
          <path
            d={pathD(overlay.draft, overlay.draftClosed)}
            fill={withAlpha(colors.tertiary, 0.2)}
            stroke={colors.tertiary}
            strokeWidth={2.5}
          />
          {overlay.draft.map((p, i) => (
            <circle key={i} cx={p[0]} cy={p[1]} r={4} fill={colors.tertiary} />
          ))}
        </g>
      )}

      {/* 8. Маршрут */}
      {r && r.points.length >= 2 && (
        <g>
          <path d={pathD(r.points, false)} fill="none" stroke="#fff" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
          <path d={pathD(r.points, false)} fill="none" stroke={primary} strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round" />
          {r.exitKind && r.nextLevel != null && (
            <Badge
              p={r.points[r.points.length - 1]}
              icon={r.exitKind === 'elevator' ? 'elevator' : 'stairs'}
              arrow={r.nextLevel > floor.level ? 'arrow_upward' : 'arrow_downward'}
              text={`${r.nextLevel}`}
              color={primary}
              fg={colors.onPrimary}
            />
          )}
        </g>
      )}
      {overlay.startPoint && <Pin p={overlay.startPoint} letter="A" color={GREEN} />}
      {overlay.endPoint && <Pin p={overlay.endPoint} letter="Б" color={primary} />}
    </g>
  );
});
