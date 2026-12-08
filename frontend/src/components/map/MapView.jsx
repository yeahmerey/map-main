import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { shapeBounds } from '../../services/campus';
import { colors as themeColors, isDark, onDarkChange } from '../../services/theme';
import { FloorLayer } from './FloorLayer';

const MIN_SCALE = 0.1;
const MAX_SCALE = 8;
const BOUNDARY = 800;
const TAP_SLOP = 10;
// keepInView: сколько пикселей пустого места можно оставить у края карты
const EDGE = 24;

// Curves.easeInOut = cubic-bezier(0.42, 0, 0.58, 1)
function easeInOut(t) {
  const x1 = 0.42, x2 = 0.58;
  let lo = 0, hi = 1, u = t;
  for (let i = 0; i < 20; i++) {
    u = (lo + hi) / 2;
    const x = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
    if (x < t) lo = u;
    else hi = u;
  }
  return 3 * (1 - u) * u * u + u * u * u; // y1 = 0, y2 = 1
}

function contentBounds(floor) {
  let r = null;
  for (const s of floor.shapes) {
    const b = shapeBounds(s);
    r = r ? { l: Math.min(r.l, b.l), t: Math.min(r.t, b.t), r: Math.max(r.r, b.r), b: Math.max(r.b, b.b) } : b;
  }
  r ??= { l: 0, t: 0, r: floor.width, b: floor.height };
  // с запасом под подписи улиц
  return { l: r.l - 40, t: r.t - 40, r: r.r + 40, b: r.b + 40 };
}

/** Бледный силуэт всего корпуса: видно, где этаж находится в здании (например, 5 этаж — только вдоль Толе би). */
const Ghost = memo(function Ghost({ parts, dark }) {
  const edge = dark ? '#34323D' : '#D9D6E2';
  const fill = dark ? '#1D1C23' : '#ECEAF2';
  return (
    <g style={{ pointerEvents: 'none' }}>
      {parts.map((d, i) => (
        <path key={`e${i}`} d={d} fill="none" stroke={edge} strokeWidth={5} strokeLinejoin="miter" />
      ))}
      {parts.map((d, i) => (
        <path key={`f${i}`} d={d} fill={fill} stroke={fill} strokeWidth={1.5} />
      ))}
    </g>
  );
});

/**
 * Масштабируемая карта одного этажа (как InteractiveViewer + CustomPaint).
 * ref: { focus(rect, exact), fitAll() }. Редактор получает «сырые» события указателя
 * в координатах холста: onPointerDown / onPointerMove / onPointerUp ({x, y, clientX, clientY}).
 * keepInView — план нельзя утащить за край окна карты (и под боковую панель), а сильно уменьшить нельзя.
 * frame — общая рамка всех этажей: тогда при смене этажа вид не меняется (вписывается только один раз),
 * ghost — контур корпуса под этажом (см. FloorLayer).
 */
export const MapView = forwardRef(function MapView(
  { floor, overlay, onTap, panEnabled = true, background, onPointerDown, onPointerMove, onPointerUp, padding = 0, keepInView = false, frame = null, ghost = null },
  ref,
) {
  const hostRef = useRef(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const paddingRef = useRef(padding);
  paddingRef.current = padding;
  const [m, setM] = useState({ s: 1, tx: 0, ty: 0 });
  const mRef = useRef(m);
  const anim = useRef(0);
  const fitted = useRef({ level: null, w: null });
  const [dark, setDark] = useState(isDark());
  const floorRef = useRef(floor);
  floorRef.current = floor;
  const keepRef = useRef(keepInView);
  keepRef.current = keepInView;
  const frameRef = useRef(frame);
  frameRef.current = frame;
  /** Что вписываем в окно и в каких границах держим карту. */
  const bounds = useCallback(() => frameRef.current ?? contentBounds(floorRef.current), []);

  useEffect(() => onDarkChange(setDark), []);

  const setMatrix = useCallback((next) => {
    mRef.current = next;
    setM(next);
  }, []);

  const matrixFor = useCallback(
    (t, pad = 0.9, maxScale = 4) => {
      const { w, h } = sizeRef.current;
      if (!w || !h) return { s: 1, tx: 0, ty: 0 };
      const padding = paddingRef.current;
      let area = { l: padding, t: padding, r: w - padding, b: h - padding };
      if (area.r - area.l < 100 || area.b - area.t < 100) area = { l: 0, t: 0, r: w, b: h };
      const tw = t.r - t.l, th = t.b - t.t;
      const s = Math.min(Math.min((area.r - area.l) / tw, (area.b - area.t) / th) * pad, maxScale);
      return {
        s,
        tx: (area.l + area.r) / 2 - ((t.l + t.r) / 2) * s,
        ty: (area.t + area.b) / 2 - ((t.t + t.b) / 2) * s,
      };
    },
    [],
  );

  // План вписывается при открытии этажа (с общей рамкой — только один раз)
  // и при изменении ширины окна (высота не важна).
  const fitIfNeeded = useCallback(() => {
    const { w, h } = sizeRef.current;
    if (!w || !h) return;
    const key = frameRef.current ? 'frame' : floorRef.current.level;
    if (fitted.current.level === key && fitted.current.w === w) return;
    fitted.current = { level: key, w };
    cancelAnimationFrame(anim.current);
    setMatrix(matrixFor(bounds()));
  }, [matrixFor, setMatrix, bounds]);

  useLayoutEffect(() => {
    const el = hostRef.current;
    const measure = () => {
      const r = el.getBoundingClientRect();
      sizeRef.current = { w: r.width, h: r.height };
      fitIfNeeded();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitIfNeeded]);

  useLayoutEffect(() => {
    fitIfNeeded();
  }, [floor.level, fitIfNeeded]);

  /** Ограничить сдвиг и масштаб (см. keepInView). */
  const clamp = useCallback(
    (next) => {
      const { w, h } = sizeRef.current;
      const f = floorRef.current;
      let s = Math.min(Math.max(next.s, MIN_SCALE), MAX_SCALE);
      let { tx, ty } = next;
      if (keepRef.current && w && h) {
        const b = bounds();
        const bw = b.r - b.l, bh = b.b - b.t;
        // меньше, чем «весь план в окне» × 0.6, не уменьшаем
        const fit = Math.min((w - 2 * EDGE) / bw, (h - 2 * EDGE) / bh);
        if (s < fit * 0.6) {
          const k = (fit * 0.6) / s;
          // уменьшение упёрлось в предел — держим центр окна на месте
          tx = w / 2 - (w / 2 - tx) * k;
          ty = h / 2 - (h / 2 - ty) * k;
          s = fit * 0.6;
        }
        // План помещается — целиком внутри окна; не помещается — без пустоты больше EDGE у краёв.
        const lo = (size, from, to) => Math.min(EDGE - from * s, size - EDGE - to * s);
        const hi = (size, from, to) => Math.max(EDGE - from * s, size - EDGE - to * s);
        tx = Math.min(Math.max(tx, lo(w, b.l, b.r)), hi(w, b.l, b.r));
        ty = Math.min(Math.max(ty, lo(h, b.t, b.b)), hi(h, b.t, b.b));
        return { s, tx, ty };
      }
      // видимая область не уходит дальше BOUNDARY от плана (если она меньше границы)
      const minX = -BOUNDARY, maxX = f.width + BOUNDARY, minY = -BOUNDARY, maxY = f.height + BOUNDARY;
      if (w / s <= maxX - minX) tx = Math.min(Math.max(tx, w - maxX * s), -minX * s);
      if (h / s <= maxY - minY) ty = Math.min(Math.max(ty, h - maxY * s), -minY * s);
      return { s, tx, ty };
    },
    [bounds],
  );

  const animateTo = useCallback(
    (rawTarget) => {
      const target = clamp(rawTarget);
      cancelAnimationFrame(anim.current);
      const from = mRef.current;
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min((now - t0) / 450, 1);
        const e = easeInOut(k);
        setMatrix({
          s: from.s + (target.s - from.s) * e,
          tx: from.tx + (target.tx - from.tx) * e,
          ty: from.ty + (target.ty - from.ty) * e,
        });
        if (k < 1) anim.current = requestAnimationFrame(step);
      };
      anim.current = requestAnimationFrame(step);
    },
    [setMatrix, clamp],
  );

  useImperativeHandle(
    ref,
    () => ({
      /** Показать область. exact — без запаса вокруг (для маршрута), иначе с контекстом (для комнаты). */
      focus(r, exact = false) {
        if (exact) {
          animateTo(matrixFor(r, 0.92, 3.5));
          return;
        }
        const cx = (r.l + r.r) / 2, cy = (r.t + r.b) / 2;
        const side = Math.max(Math.max(r.r - r.l, r.b - r.t) * 3, 260);
        animateTo(matrixFor({ l: cx - side / 2, t: cy - side / 2, r: cx + side / 2, b: cy + side / 2 }, 0.9, 3.5));
      },
      fitAll() {
        animateTo(matrixFor(bounds()));
      },
    }),
    [animateTo, matrixFor, bounds],
  );

  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  // ---------------------------------------------------------------- жесты
  const pointers = useRef(new Map());
  const gesture = useRef({ active: null, downAt: null, moved: 0, pinch: null, count: 0 });

  const toWorld = (clientX, clientY) => {
    const r = hostRef.current.getBoundingClientRect();
    const { s, tx, ty } = mRef.current;
    return [(clientX - r.left - tx) / s, (clientY - r.top - ty) / s];
  };

  const zoomAt = (clientX, clientY, factor, base = mRef.current) => {
    const r = hostRef.current.getBoundingClientRect();
    const px = clientX - r.left, py = clientY - r.top;
    const s = Math.min(Math.max(base.s * factor, MIN_SCALE), MAX_SCALE);
    const k = s / base.s;
    return { s, tx: px - (px - base.tx) * k, ty: py - (py - base.ty) * k };
  };

  useEffect(() => {
    const el = hostRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      cancelAnimationFrame(anim.current);
      setMatrix(clamp(zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY / 200))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const raw = (e) => {
    const [x, y] = toWorld(e.clientX, e.clientY);
    return { x, y, clientX: e.clientX, clientY: e.clientY };
  };

  const handleDown = (e) => {
    if (e.button !== undefined && e.button > 0 && e.pointerType === 'mouse') return;
    cancelAnimationFrame(anim.current);
    hostRef.current.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    g.count = pointers.current.size;
    if (g.count === 1) {
      g.downAt = { x: e.clientX, y: e.clientY };
      g.moved = 0;
      g.multi = false;
      if (onPointerDown) {
        g.active = e.pointerId;
        onPointerDown(raw(e));
      }
    } else {
      g.active = null; // второй палец — это зум, рисование отменяем
      g.multi = true;
      g.pinch = null;
    }
  };

  const handleMove = (e) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const g = gesture.current;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (g.downAt) g.moved = Math.max(g.moved, Math.hypot(cur.x - g.downAt.x, cur.y - g.downAt.y));
    if (onPointerMove && e.pointerId === g.active) onPointerMove(raw(e));

    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      if (!g.pinch) {
        g.pinch = { mid, dist, m: mRef.current };
        return;
      }
      let next = zoomAt(g.pinch.mid.x, g.pinch.mid.y, dist / g.pinch.dist, g.pinch.m);
      if (panEnabled) next = { ...next, tx: next.tx + mid.x - g.pinch.mid.x, ty: next.ty + mid.y - g.pinch.mid.y };
      setMatrix(clamp(next));
    } else if (panEnabled && !g.multi) {
      const { s, tx, ty } = mRef.current;
      setMatrix(clamp({ s, tx: tx + cur.x - prev.x, ty: ty + cur.y - prev.y }));
    }
  };

  const handleUp = (e, cancelled = false) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (onPointerUp) {
      if (e.pointerId === g.active && !cancelled) onPointerUp(raw(e));
    } else if (onTap && !cancelled && !g.multi && pointers.current.size === 0 && g.moved < TAP_SLOP) {
      const [x, y] = toWorld(e.clientX, e.clientY);
      onTap([x, y]);
    }
    if (e.pointerId === g.active) g.active = null;
    if (pointers.current.size < 2) g.pinch = null;
    if (pointers.current.size === 0) g.downAt = null;
  };

  const colors = themeColors();

  return (
    <div
      ref={hostRef}
      className="map-view"
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={(e) => handleUp(e)}
      onPointerCancel={(e) => handleUp(e, true)}
    >
      <svg className="map-svg" width="100%" height="100%">
        <g transform={`matrix(${m.s} 0 0 ${m.s} ${m.tx} ${m.ty})`}>
          {background && (
            <image
              href={background.url}
              x={background.left}
              y={background.top}
              width={background.width * background.scale}
              height={background.height * background.scale}
              opacity={background.opacity}
              preserveAspectRatio="none"
              style={{ pointerEvents: 'none' }}
            />
          )}
          {ghost?.length > 0 && <Ghost parts={ghost} dark={dark} />}
          {/* key: при смене этажа новый план плавно проявляется */}
          <g key={frame ? floor.level : 'floor'} className={frame ? 'floor-enter' : undefined}>
            <FloorLayer floor={floor} overlay={overlay} colors={colors} dark={dark} site={frame} />
          </g>
        </g>
      </svg>
    </div>
  );
});
