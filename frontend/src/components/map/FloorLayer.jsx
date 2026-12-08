import { memo } from 'react';
import { floorNode, floorRooms, floorShape, pathD, shapeBounds, shapeCenter, shapeLabel, shapePts } from '../../services/campus';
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
function Streets({ b, dark }) {
  const color = dark ? '#8FA3BF' : '#6B7A90';
  const line = withAlpha(color, 0.35);
  const gap = 26;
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
export const FloorLayer = memo(function FloorLayer({ floor, overlay, colors, dark }) {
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

  return (
    <g>
      {parts.map((d, i) => (
        <path key={`w${i}`} d={d} fill="none" stroke={wall} strokeWidth={13} strokeLinejoin="miter" />
      ))}
      {parts.map((d, i) => (
        <path key={`f${i}`} d={d} fill={floorFill} stroke={floorFill} strokeWidth={2} />
      ))}
      <Streets b={sb} dark={dark} />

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
