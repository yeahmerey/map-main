import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapView } from '../components/map/MapView';
import { FloorSelector, RoundButton, SearchBar } from '../components/map/MapWidgets';
import { PlaceCard } from '../components/map/PlaceCard';
import { ProfileSheet } from '../components/map/ProfileSheet';
import { RoutePanel } from '../components/map/RoutePanel';
import { RecentChips, RoutePlanner } from '../components/map/RoutePlanner';
import { ShaftCard } from '../components/map/ShaftCard';
import { FilledButton, TextButton, TonalButton } from '../components/ui/Buttons';
import { CenterSpinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useUi } from '../context/UiContext';
import { api } from '../services/api';
import {
  campusFrame,
  campusGhost,
  floorNode,
  floorShape,
  hitShaft,
  hitShape,
  pointForShape,
  shapeBounds,
  shaftLevels,
  shaftNode,
} from '../services/campus';
import { fetchRecent, saveRecent, withRoute, withoutRoute } from '../services/recentRoutes';
import { SearchPage } from './SearchPage';

function useWide() {
  const q = '(min-width: 900px)';
  const [wide, setWide] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const h = () => setWide(m.matches);
    m.addEventListener('change', h);
    return () => m.removeEventListener('change', h);
  }, []);
  return wide;
}

export function MapPage() {
  const c = useCampus();
  const auth = useAuth();
  const ui = useUi();
  const navigate = useNavigate();
  const wide = useWide();
  const view = useRef(null);

  const [level, setLevel] = useState(null);
  const [selected, setSelected] = useState(null);
  const [shaft, setShaft] = useState(null); // выбранная лестница / лифт: { kind, verticalId }
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [routeIdx, setRouteIdx] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [step, setStep] = useState(0);
  const [searchReq, setSearchReq] = useState(null);
  // «Откуда / Куда» в боковой панели и история маршрутов
  const userId = auth.user?.uid;
  const [planFrom, setPlanFrom] = useState(null);
  const [planTo, setPlanTo] = useState(null);
  const [recent, setRecent] = useState([]);
  const recentRemote = useRef(false); // история на сервере (Firestore) или пока в браузере
  const recentRef = useRef([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchRecent(userId).then(({ items, remote }) => {
        if (!alive) return;
        recentRemote.current = remote;
        recentRef.current = items;
        setRecent(items);
      });
    load();
    // история общая для всех устройств — обновляем, когда пользователь вернулся на вкладку
    const onFocus = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [userId]);
  const updateRecent = (fn) => {
    const items = fn(recentRef.current);
    recentRef.current = items;
    setRecent(items);
    saveRecent(userId, items, recentRemote.current).then((remote) => {
      recentRemote.current = remote;
    });
  };

  const route = routes.length ? routes[Math.min(Math.max(routeIdx, 0), routes.length - 1)] : null;
  const routing = from != null && to != null;

  // как addPostFrameCallback: показать область после того, как этаж отрисуется
  const focusLater = (rect, exact = false) =>
    requestAnimationFrame(() => requestAnimationFrame(() => view.current?.focus(rect, exact)));

  const focusSegment = (s) => {
    if (!s || !s.points.length) return;
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const [x, y] of s.points) {
      l = Math.min(l, x - 0.5);
      t = Math.min(t, y - 0.5);
      r = Math.max(r, x + 0.5);
      b = Math.max(b, y + 0.5);
    }
    focusLater({ l: l - 30, t: t - 30, r: r + 30, b: b + 30 }, true);
  };

  /** Открыть поиск; результат — выбранная точка или undefined. */
  const search = (pickStart = false, showRecent = false) =>
    new Promise((resolve) => setSearchReq({ pickStart, showRecent, resolve }));

  const showPlace = (p) => {
    setShaft(null);
    setSelected(p);
    setLevel(p.level);
    const f = c.floor(p.level);
    const s = p.shapeId && f ? floorShape(f, p.shapeId) : null;
    if (s) focusLater(shapeBounds(s));
  };

  const build = async (frm, dst) => {
    let rs = [];
    try {
      rs = await api.route(
        { level: frm.level, shapeId: frm.shapeId ?? null, nodeId: frm.nodeId ?? null },
        { level: dst.level, shapeId: dst.shapeId ?? null, nodeId: dst.nodeId ?? null },
        dst.title,
      );
    } catch (e) {
      ui.snack(e.message);
    }
    setFrom(frm);
    setTo(dst);
    setSelected(null);
    setShaft(null);
    setRoutes(rs);
    setRouteIdx(0);
    setStep(0);
    setCollapsed(false);
    setLevel(frm.level);
    if (!rs.length) {
      ui.snack('Маршрут не найден: эти места не связаны коридорами на карте. Администратор может добавить связь в редакторе.');
      return;
    }
    updateRecent((list) => withRoute(list, frm, dst));
    focusSegment(rs[0].segments.find((s) => s.level === frm.level));
  };

  const openSearch = async () => {
    // на телефоне история маршрутов — в окне поиска (на компьютере она в боковой панели)
    const p = await search(false, !wide);
    if (p) showPlace(p);
  };

  const routeTo = async (dst) => {
    let frm = from;
    if (!frm) {
      frm = await search(true);
      if (!frm) return;
    }
    build(frm, dst);
  };

  const routeFrom = async (frm) => {
    const dst = await search();
    if (!dst) return;
    build(frm, dst);
  };

  /** Перейти к шагу маршрута: переключить этаж и показать этот кусок пути. */
  const goStep = (ri, st) => {
    if (ri < 0 || ri >= routes.length) return;
    const segs = routes[ri].segments;
    const s = Math.min(Math.max(st, 0), segs.length - 1);
    setRouteIdx(ri);
    setStep(s);
    setLevel(segs[s].level);
    focusSegment(segs[s]);
  };

  /** Точка из истории ещё есть на карте (помещение могли удалить в редакторе). */
  const exists = (p) => {
    const f = c.floor(p.level);
    if (!f) return false;
    return p.shapeId ? !!floorShape(f, p.shapeId) : !!(p.nodeId && floorNode(f, p.nodeId));
  };

  const openRecent = (r) => {
    if (!exists(r.from) || !exists(r.to)) {
      ui.snack('Этого места больше нет на карте — маршрут убран из истории');
      updateRecent((list) => withoutRoute(list, r));
      return;
    }
    build(r.from, r.to);
  };

  /** Выбрали точку в панели «Откуда / Куда»: если есть обе — сразу строим маршрут. */
  const plan = (frm, dst) => {
    if (frm && dst) {
      setPlanFrom(null);
      setPlanTo(null);
      build(frm, dst);
    } else {
      setPlanFrom(frm);
      setPlanTo(dst);
      // показываем выбранную точку на карте, но карточку места не открываем — панель остаётся
      const p = dst || frm;
      if (p) {
        setLevel(p.level);
        const f = c.floor(p.level);
        const sh = p.shapeId && f ? floorShape(f, p.shapeId) : null;
        if (sh) focusLater(shapeBounds(sh));
      }
    }
  };

  const clearRoute = () => {
    setFrom(null);
    setTo(null);
    setRoutes([]);
  };

  const profile = () =>
    ui.sheet((close) => <ProfileSheet close={close} onAdmin={() => navigate('/admin')} />);

  const levels = c.floors.map((f) => f.level);
  const cur = level != null && levels.includes(level) ? level : levels.includes(1) ? 1 : levels[0];
  const floor = cur != null ? c.floor(cur) : null;
  const seg = route?.segments.find((s) => s.level === cur) ?? null;
  const highlight = routing ? (to?.level === cur ? to?.shapeId : null) : selected?.shapeId;
  const showShaft = shaft && !routing && !selected;
  const ringNode = showShaft ? shaftNode(floor, shaft.kind, shaft.verticalId)?.id ?? null : null;
  // все этажи на одном холсте: общая рамка и бледный контур корпуса под текущим этажом
  const frame = useMemo(() => campusFrame(c.floors), [c.floors]);
  const ghost = useMemo(() => campusGhost(c.floors, cur, frame?.axis ?? null), [c.floors, cur, frame]);
  let start = null, end = null;
  if (route) {
    const first = route.segments[0], last = route.segments[route.segments.length - 1];
    if (first.level === cur) start = first.points[0];
    if (last.level === cur) end = last.points[last.points.length - 1];
  }

  const overlay = useMemo(
    () => ({ highlight, route: seg, startPoint: start, endPoint: end, ringNode }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [highlight, seg, start?.[0], start?.[1], end?.[0], end?.[1], ringNode],
  );

  const onTap = useCallback(
    (p) => {
      if (routing || !floor) return;
      // лестница / лифт важнее комнаты под ним: по ним переходят между этажами
      const n = hitShaft(floor, p);
      if (n) {
        setSelected(null);
        setShaft({ kind: n.kind, verticalId: n.verticalId });
        return;
      }
      const s = hitShape(floor, p);
      setShaft(null);
      setSelected(s ? pointForShape(floor.level, s, c.officeIn(s.id)) : null);
    },
    [routing, floor, c],
  );

  const searchOverlay = searchReq && (
    <SearchPage
      pickStart={searchReq.pickStart}
      onPick={(p) => {
        setSearchReq(null);
        searchReq.resolve(p);
      }}
      onClose={() => {
        setSearchReq(null);
        searchReq.resolve(undefined);
      }}
      recent={searchReq.showRecent ? recent : []}
      onRoute={
        searchReq.showRecent
          ? (r) => {
              setSearchReq(null);
              searchReq.resolve(undefined);
              openRecent(r);
            }
          : undefined
      }
      onRemoveRoute={(r) => updateRecent((list) => withoutRoute(list, r))}
    />
  );

  if (c.loading) return <CenterSpinner />;
  if (!c.floors.length) {
    return (
      <div className="center-fill pad24">
        <div className="col center gap-16">
          <div className="center-text">{c.error ?? 'Планы этажей ещё не загружены.'}</div>
          {c.error && <TonalButton onClick={c.retry}>Повторить</TonalButton>}
          {auth.user?.isAdmin && <FilledButton onClick={c.importSeed}>Загрузить планы KBTU</FilledButton>}
          <TextButton onClick={profile}>Профиль</TextButton>
        </div>
      </div>
    );
  }

  const map = (
    <div className="map-area">
      <MapView ref={view} floor={floor} overlay={overlay} onTap={onTap} padding={8} keepInView frame={frame} ghost={ghost} />
    </div>
  );

  const floorSelector = (
    <FloorSelector
      levels={levels}
      current={cur}
      routeLevels={route?.levels ?? (selected ? [selected.level] : showShaft ? shaftLevels(c.floors, shaft.kind, shaft.verticalId) : [])}
      onSelect={(l) => {
        const i = route ? route.segments.findIndex((s) => s.level === l) : -1;
        if (i >= 0) goStep(routeIdx, i); // этаж из маршрута — сразу нужный шаг
        else setLevel(l);
      }}
    />
  );
  const profileButton = <RoundButton icon="person" onClick={profile} title="Профиль" />;

  const panel = routing ? (
    <RoutePanel
      key="route"
      from={from}
      to={to}
      routes={routes}
      index={routeIdx}
      step={step}
      collapsed={collapsed}
      onIndex={(i) => goStep(i, 0)}
      onStep={(s) => goStep(routeIdx, s)}
      onClose={clearRoute}
      onToggle={() => {
        setCollapsed(!collapsed);
        focusSegment(route?.segments.find((s) => s.level === cur));
      }}
      onChangeFrom={async () => {
        const p = await search(true);
        if (p) build(p, to);
      }}
      onChangeTo={async () => {
        const p = await search();
        if (p) build(from, p);
      }}
      onSwap={() => build(to, from)}
    />
  ) : selected ? (
    <PlaceCard
      key={selected.shapeId}
      point={selected}
      onClose={() => setSelected(null)}
      onRouteTo={() => routeTo(selected)}
      onRouteFrom={() => routeFrom(selected)}
    />
  ) : showShaft ? (
    <ShaftCard
      key={`shaft-${shaft.kind}-${shaft.verticalId}`}
      shaft={shaft}
      levels={shaftLevels(c.floors, shaft.kind, shaft.verticalId)}
      current={cur}
      onLevel={setLevel}
      onClose={() => setShaft(null)}
    />
  ) : wide ? (
    <div className="side-stack" key="idle">
      <SearchBar onClick={openSearch} />
      <RoutePlanner
        from={planFrom}
        to={planTo}
        recent={recent}
        onPickFrom={async () => {
          const p = await search(true);
          if (p) plan(p, planTo);
        }}
        onPickTo={async () => {
          const p = await search();
          if (p) plan(planFrom, p);
        }}
        onClearFrom={() => setPlanFrom(null)}
        onClearTo={() => setPlanTo(null)}
        onSwap={() => plan(planTo, planFrom)}
        onOpen={openRecent}
        onRemove={(r) => updateRecent((list) => withoutRoute(list, r))}
        onClearAll={() => updateRecent(() => [])}
      />
    </div>
  ) : (
    <div className="narrow-idle" key="search">
      <RecentChips recent={recent} onOpen={openRecent} />
      <SearchBar onClick={openSearch} />
    </div>
  );

  // Карта и панели не перекрываются: на телефоне панель под картой,
  // на широком экране (компьютер) — колонка слева, карта справа.
  if (wide) {
    return (
      <div className="map-page wide">
        <aside className="side-column">
          {floorSelector}
          <div className="h12" />
          <div className="side-panel">{panel}</div>
        </aside>
        <div className="map-wrap">
          {map}
          <div className="profile-corner">{profileButton}</div>
        </div>
        {searchOverlay}
      </div>
    );
  }
  return (
    <div className="map-page narrow">
      <div className="top-row">
        <div className="grow min0">{floorSelector}</div>
        {profileButton}
      </div>
      <div className="map-wrap">{map}</div>
      <div className="bottom-panel">
        <div className="bottom-panel-inner">{panel}</div>
      </div>
      {searchOverlay}
    </div>
  );
}
