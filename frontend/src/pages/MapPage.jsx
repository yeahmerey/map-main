import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapView } from '../components/map/MapView';
import { FloorSelector, RoundButton, SearchBar } from '../components/map/MapWidgets';
import { PlaceCard } from '../components/map/PlaceCard';
import { ProfileSheet } from '../components/map/ProfileSheet';
import { RoutePanel } from '../components/map/RoutePanel';
import { FilledButton, TextButton, TonalButton } from '../components/ui/Buttons';
import { CenterSpinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useUi } from '../context/UiContext';
import { api } from '../services/api';
import { floorShape, hitShape, pointForShape, shapeBounds } from '../services/campus';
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
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [routeIdx, setRouteIdx] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [step, setStep] = useState(0);
  const [searchReq, setSearchReq] = useState(null);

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
  const search = (pickStart = false) => new Promise((resolve) => setSearchReq({ pickStart, resolve }));

  const showPlace = (p) => {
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
    setRoutes(rs);
    setRouteIdx(0);
    setStep(0);
    setCollapsed(false);
    setLevel(frm.level);
    if (!rs.length) {
      ui.snack('Маршрут не найден: эти места не связаны коридорами на карте. Администратор может добавить связь в редакторе.');
      return;
    }
    focusSegment(rs[0].segments.find((s) => s.level === frm.level));
  };

  const openSearch = async () => {
    const p = await search();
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
  let start = null, end = null;
  if (route) {
    const first = route.segments[0], last = route.segments[route.segments.length - 1];
    if (first.level === cur) start = first.points[0];
    if (last.level === cur) end = last.points[last.points.length - 1];
  }

  const overlay = useMemo(
    () => ({ highlight, route: seg, startPoint: start, endPoint: end }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [highlight, seg, start?.[0], start?.[1], end?.[0], end?.[1]],
  );

  const onTap = useCallback(
    (p) => {
      if (routing || !floor) return;
      const s = hitShape(floor, p);
      setSelected(s ? pointForShape(floor.level, s) : null);
    },
    [routing, floor],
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
      <MapView key={`map-${cur}`} ref={view} floor={floor} overlay={overlay} onTap={onTap} padding={8} />
    </div>
  );

  const floorSelector = (
    <FloorSelector
      levels={levels}
      current={cur}
      routeLevels={route?.levels ?? []}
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
  ) : (
    <SearchBar key="search" onClick={openSearch} />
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
