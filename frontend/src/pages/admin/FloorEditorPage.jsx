import { useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import {
  BackdropSheet,
  BuildingSheet,
  NodeSheet,
  RoomSheet,
  SettingsDialog,
  TextDialog,
  VerticalDialog,
} from '../../components/admin/EditorDialogs';
import { MapView } from '../../components/map/MapView';
import { FilledButton, IconButton, TextButton, TonalButton } from '../../components/ui/Buttons';
import { AppBar, PopupMenu } from '../../components/ui/Controls';
import { Icon } from '../../components/ui/Icon';
import { CenterSpinner, Spinner } from '../../components/ui/Spinner';
import { useCampus } from '../../context/CampusContext';
import { Dialog, useUi } from '../../context/UiContext';
import { api } from '../../services/api';
import {
  cloneFloor,
  floorNode,
  floorShape,
  flat,
  hitShape,
  isRoom,
  isVertical,
  nearestNode,
  shapeCenter,
  shapePts,
  shapeTitle,
} from '../../services/campus';

const TOOLS = [
  ['select', 'Выбор', 'touch_app', true, 'Нажмите на комнату или точку, чтобы изменить'],
  ['room', 'Комната', 'crop_square', false, 'Проведите пальцем — нарисуется прямоугольная комната'],
  ['polygon', 'Сложная', 'pentagon', true, 'Ставьте углы комнаты по очереди, затем «Готово»'],
  ['building', 'Стены', 'domain', false, 'Проведите пальцем — добавится часть здания (контур стен)'],
  ['node', 'Коридор', 'timeline', false, 'Ставьте точки по коридору — они соединяются по цепочке'],
  ['edge', 'Связь', 'share', true, 'Нажмите две точки, чтобы соединить/разъединить их'],
  ['stairs', 'Лестница', 'stairs', false, 'Нажмите, где лестница. Одинаковый ID на этажах = одна лестница'],
  ['elevator', 'Лифт', 'elevator', true, 'Нажмите, где лифт. Одинаковый ID на этажах = одна шахта'],
  ['entrance', 'Вход', 'door_front', true, 'Нажмите, где вход в здание'],
  ['point', 'Точка', 'add_location_alt', true, 'Нажмите, где кулер, кофе, автомат или туалет'],
  ['move', 'Двигать', 'open_with', false, 'Перетащите точку или комнату'],
  ['delete', 'Удалить', 'delete_outline', false, 'Нажмите на точку или комнату, чтобы удалить'],
  ['door', 'Дверь', 'sensor_door', true, 'Нажмите точку коридора у двери этой комнаты'],
];
const TOOL = Object.fromEntries(TOOLS.map(([id, label, icon, outlined, hint]) => [id, { id, label, icon, outlined, hint }]));
const draws = (t) => t === 'room' || t === 'building' || t === 'move';

// Округление как в Dart (половина — от нуля).
const dround = (x) => (x < 0 ? -Math.round(-x) : Math.round(x));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const uid = (p) => `${p}_${crypto.randomUUID().slice(0, 8)}`;

export function FloorEditorPage() {
  const { level: levelParam } = useParams();
  const level = parseInt(levelParam, 10);
  const c = useCampus();
  if (c.loading) return <CenterSpinner />;
  const f = c.floor(level);
  if (!f) {
    return (
      <div className="center-fill pad24 center-text">
        Этаж {levelParam} не найден.
      </div>
    );
  }
  return <FloorEditor initial={f} />;
}

function FloorEditor({ initial }) {
  const c = useCampus();
  const ui = useUi();
  const navigate = useNavigate();
  const view = useRef(null);
  const fRef = useRef(null);
  if (fRef.current === null) fRef.current = cloneFloor(initial);
  const [, setVersion] = useState(0);
  const undo = useRef([]);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [tool, setTool] = useState('select');
  const [showGraph, setShowGraph] = useState(true);
  const [selNode, setSelNode] = useState(null);
  const [doorFor, setDoorFor] = useState(null);
  const [draft, setDraft] = useState([]);
  const [bg, setBgState] = useState(null);
  const bgRef = useRef(null);
  const g = useRef({});

  const f = fRef.current;
  const changed = () => setVersion((v) => v + 1);
  const setDirtyBoth = (v) => {
    dirtyRef.current = v;
    setDirty(v);
  };

  // ---------------------------------------------------------------- история
  const push = () => {
    undo.current.push(JSON.stringify(fRef.current));
    if (undo.current.length > 60) undo.current.shift();
    setDirtyBoth(true);
  };
  const doUndo = () => {
    if (!undo.current.length) return;
    fRef.current = JSON.parse(undo.current.pop());
    setSelNode(null);
    changed();
  };

  // ---------------------------------------------------------------- геометрия
  const nodeAt = (p, r = 16) => {
    let best = null, bd = r * r;
    for (const n of fRef.current.nodes) {
      const d = (n.x - p[0]) ** 2 + (n.y - p[1]) ** 2;
      if (d <= bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  };
  const shapeAt = (p) => hitShape(fRef.current, p) ?? hitShape(fRef.current, p, false);

  /** Выравнивание по уже стоящим точкам — чтобы коридоры были ровными. */
  const snap = ([px, py]) => {
    let x = dround(px / 2) * 2, y = dround(py / 2) * 2;
    for (const n of fRef.current.nodes) {
      if (Math.abs(n.x - x) < 7) x = n.x;
      if (Math.abs(n.y - y) < 7) y = n.y;
    }
    return [x, y];
  };
  const rect = (a, b) => {
    const p = snap(a), q = snap(b);
    const l = Math.min(p[0], q[0]), r = Math.max(p[0], q[0]), t = Math.min(p[1], q[1]), bt = Math.max(p[1], q[1]);
    return [[l, t], [r, t], [r, bt], [l, bt]];
  };
  const connect = (a, b) => {
    const fl = fRef.current;
    if (a === b) return;
    if (fl.edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))) return;
    fl.edges.push({ a, b });
  };
  const same = (e, x, y) => (e.a === x && e.b === y) || (e.a === y && e.b === x);
  const nearestOther = (p, exceptId) => nearestNode(fRef.current, p, (n) => n.id !== exceptId);
  const newShape = (kind, pts, extra = {}) => ({
    id: uid('s'),
    kind,
    points: flat(pts),
    number: '',
    name: '',
    category: 'classroom',
    doorNodeId: null,
    description: '',
    ...extra,
  });
  const newNode = (pos, extra = {}) => ({ id: uid('n'), x: pos[0], y: pos[1], kind: 'corridor', verticalId: null, name: '', ...extra });
  const removeNode = (id) => {
    const fl = fRef.current;
    fl.nodes = fl.nodes.filter((x) => x.id !== id);
    fl.edges = fl.edges.filter((x) => x.a !== id && x.b !== id);
    for (const s of fl.shapes) if (s.doorNodeId === id) s.doorNodeId = null;
  };
  const removeShape = (id) => {
    fRef.current.shapes = fRef.current.shapes.filter((x) => x.id !== id);
  };

  // ---------------------------------------------------------------- диалоги
  const verticalIds = () => {
    const ids = new Set();
    for (const fl of [...c.floors, fRef.current])
      for (const n of fl.nodes) if (isVertical(n.kind) && n.verticalId) ids.add(n.verticalId);
    return [...ids].sort();
  };
  const verticalDialog = (existing, preset) =>
    ui.dialog((close) => <VerticalDialog close={close} existing={existing} preset={preset} ids={verticalIds()} />);
  const textDialog = (title, hint, initialText = '') =>
    ui.dialog((close) => <TextDialog close={close} title={title} hint={hint} initial={initialText} />);

  const editNode = async (n) => {
    const links = fRef.current.edges.filter((e) => e.a === n.id || e.b === n.id).length;
    const action = await ui.sheet((close) => <NodeSheet close={close} node={n} links={links} />);
    switch (action) {
      case 'vertical': {
        const r = await verticalDialog(n);
        if (!r) return;
        push();
        [n.kind, n.verticalId, n.name] = r;
        changed();
        break;
      }
      case 'rename': {
        const name = await textDialog('Название входа', 'Главный вход', n.name);
        if (name == null) return;
        push();
        n.name = name;
        changed();
        break;
      }
      case 'chain':
        setTool('node');
        setSelNode(n.id);
        break;
      case 'unlink':
        push();
        fRef.current.edges = fRef.current.edges.filter((e) => e.a !== n.id && e.b !== n.id);
        changed();
        break;
      case 'delete':
        push();
        removeNode(n.id);
        setSelNode(null);
        changed();
        break;
      default:
    }
  };

  const editBuilding = async (s) => {
    const del = await ui.sheet((close) => <BuildingSheet close={close} />);
    if (del === true) {
      push();
      removeShape(s.id);
      changed();
    }
  };

  const editRoom = async (s) => {
    const draftRoom = { number: s.number, name: s.name, description: s.description, category: s.category };
    const result = await ui.sheet((close) => (
      <RoomSheet
        close={close}
        draft={draftRoom}
        shape={s}
        level={fRef.current.level}
        hasDoor={floorNode(fRef.current, s.doorNodeId) != null}
      />
    ));
    // любые изменения полей сохраняем, даже если панель закрыли мимо
    const isChanged =
      draftRoom.number.trim() !== s.number ||
      draftRoom.name.trim() !== s.name ||
      draftRoom.description.trim() !== s.description ||
      draftRoom.category !== s.category;
    if (result === 'delete') {
      push();
      removeShape(s.id);
      changed();
      return;
    }
    if (isChanged) {
      push();
      s.number = draftRoom.number.trim();
      s.name = draftRoom.name.trim();
      s.description = draftRoom.description.trim();
      s.category = draftRoom.category;
      changed();
    }
    if (result === 'door') {
      setShowGraph(true);
      setDoorFor(s.id);
      setTool('door');
    }
  };

  // ---------------------------------------------------------------- нажатия
  const tap = async (p) => {
    const fl = fRef.current;
    switch (tool) {
      case 'select': {
        const n = nodeAt(p);
        if (n && showGraph) {
          setSelNode(n.id);
          await editNode(n);
          return;
        }
        const s = shapeAt(p);
        if (!s) setSelNode(null);
        else if (isRoom(s)) await editRoom(s);
        else await editBuilding(s);
        break;
      }
      case 'polygon':
        setDraft((d) => [...d, snap(p)]);
        break;
      case 'node': {
        const existing = nodeAt(p);
        if (existing) {
          setSelNode(existing.id);
          return;
        }
        push();
        const n = newNode(snap(p));
        fl.nodes.push(n);
        if (selNode != null && floorNode(fl, selNode)) connect(selNode, n.id);
        setSelNode(n.id);
        changed();
        break;
      }
      case 'edge': {
        const n = nodeAt(p);
        if (!n) {
          setSelNode(null);
          return;
        }
        if (selNode == null || selNode === n.id) {
          setSelNode(n.id);
          return;
        }
        push();
        if (fl.edges.some((e) => same(e, selNode, n.id))) fl.edges = fl.edges.filter((e) => !same(e, selNode, n.id));
        else connect(selNode, n.id);
        setSelNode(n.id);
        changed();
        break;
      }
      case 'stairs':
      case 'elevator': {
        const res = await verticalDialog(null, tool === 'elevator' ? 'elevator' : 'stairs');
        if (!res) return;
        push();
        const n = newNode(snap(p), { kind: res[0], verticalId: res[1], name: res[2] });
        fRef.current.nodes.push(n);
        const near = nearestOther([n.x, n.y], n.id);
        if (near && dist([near.x, near.y], [n.x, n.y]) < 120) connect(n.id, near.id);
        setSelNode(n.id);
        changed();
        break;
      }
      case 'entrance': {
        const name = await textDialog('Название входа', 'Главный вход');
        if (name == null) return;
        push();
        const n = newNode(snap(p), { kind: 'entrance', name });
        fRef.current.nodes.push(n);
        const near = nearestOther([n.x, n.y], n.id);
        if (near && dist([near.x, near.y], [n.x, n.y]) < 120) connect(n.id, near.id);
        changed();
        break;
      }
      case 'delete': {
        const n = nodeAt(p);
        if (n && showGraph) {
          push();
          removeNode(n.id);
          if (selNode === n.id) setSelNode(null);
          changed();
          return;
        }
        const s = shapeAt(p);
        if (s) {
          push();
          removeShape(s.id);
          changed();
        }
        break;
      }
      case 'door': {
        const n = nodeAt(p, 24);
        const s = floorShape(fl, doorFor);
        if (n && s) {
          push();
          s.doorNodeId = n.id;
          changed();
          ui.snack(`Дверь для «${shapeTitle(s)}» указана`);
        }
        setTool('select');
        setDoorFor(null);
        break;
      }
      case 'point': {
        // Маленькая метка-помещение: показывается иконкой, ищется по типу.
        push();
        const [cx, cy] = snap(p);
        const r = 10;
        const s = newShape('room', [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]], { category: 'water' });
        s.doorNodeId = nearestNode(fl, [cx, cy])?.id ?? null;
        fl.shapes.push(s);
        changed();
        await editRoom(s);
        break;
      }
      default:
    }
  };

  const finishPolygon = () => {
    if (draft.length < 3) return;
    push();
    const s = newShape('room', draft);
    s.doorNodeId = nearestNode(fRef.current, shapeCenter(s))?.id ?? null;
    fRef.current.shapes.push(s);
    setDraft([]);
    changed();
    editRoom(s);
  };

  // ---------------------------------------------------------------- жесты
  const onDown = (e) => {
    const p = [e.x, e.y];
    Object.assign(g.current, { downLocal: p, downGlobal: [e.clientX, e.clientY], dragLast: p, dragNode: null, dragShape: null, dragPushed: false });
    if (tool === 'move') {
      const n = nodeAt(p);
      if (n) g.current.dragNode = n.id;
      else g.current.dragShape = shapeAt(p)?.id ?? null;
    }
  };

  const onMove = (e) => {
    const p = [e.x, e.y];
    const st = g.current;
    if (tool === 'room' || tool === 'building') {
      if (st.downLocal) setDraft(rect(st.downLocal, p));
    } else if (tool === 'move' && (st.dragNode || st.dragShape)) {
      if (!st.dragPushed) {
        push();
        st.dragPushed = true;
      }
      const last = st.dragLast ?? p;
      const d = [p[0] - last[0], p[1] - last[1]];
      if (st.dragNode) {
        const n = floorNode(fRef.current, st.dragNode);
        [n.x, n.y] = snap(p);
      } else {
        const s = floorShape(fRef.current, st.dragShape);
        s.points = flat(shapePts(s).map(([x, y]) => [x + d[0], y + d[1]]));
      }
      st.dragLast = p;
      changed();
    }
  };

  const onUp = (e) => {
    const st = g.current;
    const moved = st.downGlobal ? Math.hypot(e.clientX - st.downGlobal[0], e.clientY - st.downGlobal[1]) : 0;
    const p = [e.x, e.y];
    if ((tool === 'room' || tool === 'building') && st.downLocal) {
      const pts = rect(st.downLocal, p);
      setDraft([]);
      const w = pts[2][0] - pts[0][0], h = pts[2][1] - pts[0][1];
      if (w >= 6 && h >= 6) {
        push();
        const fl = fRef.current;
        const s = newShape(tool === 'room' ? 'room' : 'building', pts);
        if (isRoom(s)) {
          s.doorNodeId = nearestNode(fl, shapeCenter(s))?.id ?? null;
          fl.shapes.push(s);
        } else {
          // стены рисуем под комнатами
          const firstRoom = fl.shapes.findIndex(isRoom);
          fl.shapes.splice(firstRoom < 0 ? fl.shapes.length : firstRoom, 0, s);
        }
        changed();
        if (isRoom(s)) editRoom(s);
      }
    } else if (moved < 10 && !draws(tool)) {
      tap(p);
    } else if (tool === 'move') {
      st.dragNode = null;
      st.dragShape = null;
    }
    st.downLocal = null;
  };

  // ---------------------------------------------------------------- меню
  const settings = async () => {
    const r = await ui.dialog((close) => <SettingsDialog close={close} floor={fRef.current} />);
    if (!r) return;
    push();
    const fl = fRef.current;
    const num = (s) => (/^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(s) ? parseFloat(s) : null);
    fl.title = r.title.trim() ? r.title.trim() : fl.title;
    fl.metersPerUnit = num(r.mpu.replaceAll(',', '.')) ?? fl.metersPerUnit;
    fl.width = num(r.w) ?? fl.width;
    fl.height = num(r.h) ?? fl.height;
    changed();
  };

  const check = async () => {
    try {
      const res = await api.checkFloor(fRef.current);
      await ui.dialog((close) => (
        <Dialog title="Проверка этажа" actions={<TextButton onClick={() => close()}>OK</TextButton>}>
          <div className="pre-line">{res.text}</div>
        </Dialog>
      ));
    } catch (e) {
      ui.snack(e.message);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await c.saveFloor(cloneFloor(fRef.current));
      setDirtyBoth(false);
      ui.snack('Этаж сохранён — изменения увидят все пользователи');
    } catch (e) {
      ui.snack(`Не удалось сохранить: ${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------------- подложка
  // Фото-подложка живёт только пока открыт редактор: в браузере её некуда сохранить.
  const setBg = (b) => {
    if (bgRef.current && (!b || b.url !== bgRef.current.url)) URL.revokeObjectURL(bgRef.current.url);
    bgRef.current = b;
    setBgState(b);
  };
  useEffect(() => () => bgRef.current && URL.revokeObjectURL(bgRef.current.url), []);

  const pickImage = () =>
    new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => resolve({ url, width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(null);
        };
        img.src = url;
      };
      input.click();
    });

  const backdropSheetOpen = useRef(false);

  const pickBackdrop = async (refresh) => {
    const img = await pickImage();
    if (!img) return;
    const fl = fRef.current;
    // Скриншот 590 px шириной (как исходные) совмещаем автоматически: так строились стартовые планы.
    const b =
      Math.round(img.width) === 590
        ? { ...img, left: -40, top: -840, scale: 2, opacity: 0.5 }
        : { ...img, left: 0, top: 0, scale: fl.width / img.width, opacity: 0.5 };
    setBg(b);
    if (refresh) refresh();
    else backdropSheet();
  };

  const backdropSheet = () => {
    if (backdropSheetOpen.current) return;
    backdropSheetOpen.current = true;
    ui.sheet(
      () => <BackdropSheet getBg={() => bgRef.current} setBg={setBg} onPick={pickBackdrop} floor={fRef.current} />,
      { transparent: true },
    ).then(() => {
      backdropSheetOpen.current = false;
    });
  };

  // ---------------------------------------------------------------- уход без сохранения
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyRef.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    ui.dialog((close) => (
      <Dialog
        title="Есть несохранённые изменения"
        actions={
          <>
            <TextButton onClick={() => close(false)}>Остаться</TextButton>
            <TextButton onClick={() => close(true)}>Выйти</TextButton>
          </>
        }
      >
        Выйти без сохранения?
      </Dialog>
    )).then((leave) => {
      if (leave === true) {
        dirtyRef.current = false;
        blocker.proceed();
      } else blocker.reset();
    });
  }, [blocker, ui]);
  useEffect(() => {
    const h = (e) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, []);

  // ---------------------------------------------------------------- UI
  // новый объект при каждом изменении — карта перерисовывает план
  const floorView = { ...f, shapes: [...f.shapes], nodes: [...f.nodes], edges: [...f.edges] };
  const overlay = useMemo(
    () => ({
      showNodes: showGraph,
      showEdges: showGraph,
      selectedNodeId: selNode,
      draft,
      draftClosed: tool !== 'polygon',
      highlight: doorFor,
    }),
    [showGraph, selNode, draft, tool, doorFor],
  );

  const menu = (v) => {
      switch (v) {
        case 'graph':
          setShowGraph((x) => !x);
          break;
        case 'bg':
          if (bgRef.current == null) pickBackdrop();
          else backdropSheet();
          break;
        case 'settings':
          settings();
          break;
        case 'check':
          check();
          break;
        case 'fit':
          view.current?.fitAll();
          break;
        default:
      }
  };

  const background = bg && { url: bg.url, left: bg.left, top: bg.top, width: bg.width, height: bg.height, scale: bg.scale, opacity: bg.opacity };

  return (
    <div className="page editor">
      <AppBar
        title={f.title}
        onBack={() => navigate('/admin')}
        actions={
          <>
            <IconButton icon="undo" title="Отменить" disabled={!undo.current.length} onClick={doUndo} />
            <PopupMenu
              onSelect={menu}
              items={[
                { value: 'graph', label: 'Показывать маршрутную сеть', checked: showGraph },
                { value: 'bg', label: 'Фото-подложка' },
                { value: 'check', label: 'Проверить этаж' },
                { value: 'settings', label: 'Настройки этажа' },
                { value: 'fit', label: 'Показать весь этаж' },
              ]}
            />
            <FilledButton className="mr8" disabled={!dirty || saving} onClick={save}>
              {saving ? <Spinner size={16} stroke={2} /> : 'Сохранить'}
            </FilledButton>
          </>
        }
      />
      <div className={`hint-bar ${tool === 'door' ? 'door' : ''}`}>{TOOL[tool].hint}</div>
      <div className="editor-map">
        <MapView
          ref={view}
          floor={floorView}
          overlay={overlay}
          panEnabled={!draws(tool)}
          background={background}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
        />
        {tool === 'polygon' && draft.length > 0 && (
          <div className="polygon-actions">
            <TonalButton onClick={() => setDraft((d) => d.slice(0, -1))}>Назад</TonalButton>
            <FilledButton disabled={draft.length < 3} onClick={finishPolygon}>
              Готово ({draft.length})
            </FilledButton>
          </div>
        )}
      </div>
      <nav className="toolbar">
        {TOOLS.filter(([id]) => id !== 'door').map(([id]) => {
          const t = TOOL[id];
          return (
            <button
              type="button"
              key={id}
              className={`tool ${tool === id ? 'active' : ''}`}
              onClick={() => {
                setTool(id);
                setDraft([]);
                setDoorFor(null);
                if (id !== 'node' && id !== 'edge') setSelNode(null);
              }}
            >
              <Icon name={t.icon} outlined={t.outlined} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

