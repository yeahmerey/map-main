import { useEffect, useState } from 'react';
import { CatIcon, Icon } from '../components/ui/Icon';
import { IconButton } from '../components/ui/Buttons';
import { FilterChip } from '../components/ui/Controls';
import { Avatar, ListTile } from '../components/ui/ListTile';
import { useCampus } from '../context/CampusContext';
import { api } from '../services/api';
import { categoryLabel, entrances, floorShape, pointForShape } from '../services/campus';
import { categoryIcon, categoryTint, withAlpha } from '../services/categoryStyle';
import { DeanContacts } from '../components/map/DeanContacts';
import { RecentRouteRow } from '../components/map/RoutePlanner';
import { routeKey } from '../services/recentRoutes';

const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[\s\-–—.,№#]+/g, ' ').trim();

/** Деканаты вне главного корпуса (нет кабинета на карте) — показываем контакты прямо в поиске. */
function offMapOffices(deans, query, category) {
  const q = norm(query);
  return deans.filter((d) => {
    if (d.places.length > 0) return false;
    if (!q) return category === 'dean';
    const words = [d.short, `деканат ${d.short}`, d.name, `деканат ${d.name}`].map(norm);
    return words.some((w) => w.startsWith(q) || w.split(' ').some((x) => x.startsWith(q)));
  });
}

const QUICK = ['wc', 'food', 'coffee', 'dean', 'medical', 'library', 'coworking', 'water', 'lecture'];

/**
 * Поиск места на весь экран. onPick(point) — выбранная точка маршрута, onClose() — назад.
 * pickStart — выбираем «где я сейчас»: показываем ещё и входы в здание.
 * recent / onRoute / onRemoveRoute — недавние маршруты (пока ничего не введено).
 */
export function SearchPage({ pickStart = false, onPick, onClose, recent = [], onRoute, onRemoveRoute }) {
  const c = useCampus();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState(null);
  const [result, setResult] = useState({ key: '', hits: [] });
  const [openOffice, setOpenOffice] = useState(null);
  const query = q.trim();
  const key = query ? `q:${query}` : category ? `c:${category}` : '';

  useEffect(() => {
    if (!key) {
      setResult({ key: '', hits: [] });
      return undefined;
    }
    const ctrl = new AbortController();
    const req = query ? api.search(query, ctrl.signal) : api.byCategory(category, ctrl.signal);
    req.then((hits) => setResult({ key, hits })).catch(() => {});
    return () => ctrl.abort();
  }, [key, query, category]);

  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const hits = result.key === key ? result.hits : key === '' ? [] : null;
  const offMap = hits ? offMapOffices(c.deans, query, category) : [];

  const pick = (h) => {
    const f = c.floor(h.level);
    const s = f && floorShape(f, h.shapeId);
    if (s) onPick(pointForShape(h.level, s, c.officeIn(s.id)));
  };

  return (
    <div className="page search-page">
      <header className="appbar">
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Назад">
          <Icon name="arrow_back" />
        </button>
        <input
          className="search-input"
          autoFocus
          value={q}
          placeholder={pickStart ? 'Номер ближайшей двери' : 'Аудитория, место или преподаватель'}
          onChange={(e) => {
            setQ(e.target.value);
            setCategory(null);
          }}
          enterKeyHint="search"
        />
        {q && <IconButton icon="close" onClick={() => setQ('')} title="Очистить" />}
      </header>
      <div className="page-body">
        {!query && (
          <>
            <div className="chips">
              {QUICK.map((cat) => (
                <FilterChip
                  key={cat}
                  icon={<CatIcon icon={categoryIcon(cat)} size={18} />}
                  label={categoryLabel(cat)}
                  selected={category === cat}
                  onClick={() => setCategory(category === cat ? null : cat)}
                />
              ))}
            </div>
            {onRoute && category == null && recent.length > 0 && (
              <>
                <div className="list-header">Недавние маршруты</div>
                <div className="planner-recent">
                  {recent.map((r) => (
                    <RecentRouteRow key={routeKey(r)} r={r} onOpen={onRoute} onRemove={onRemoveRoute} />
                  ))}
                </div>
              </>
            )}
            {pickStart && category == null && (
              <>
                <div className="list-header">Я у входа</div>
                {entrances(c.floors).map(([level, n]) => (
                  <ListTile
                    key={`${level}-${n.id}`}
                    leading={
                      <Avatar>
                        <Icon name="door_front" />
                      </Avatar>
                    }
                    title={n.name || 'Вход'}
                    subtitle={`${level} этаж`}
                    onClick={() => onPick({ level, nodeId: n.id, title: n.name || 'Вход', short: 'Вход' })}
                  />
                ))}
              </>
            )}
          </>
        )}
        {query && hits && hits.length === 0 && offMap.length === 0 && <div className="empty-text">Ничего не нашлось</div>}
        {offMap.map((d) => {
          const tint = categoryTint('dean');
          const open = openOffice === d.id;
          return (
            <div key={d.id}>
              <ListTile
                leading={
                  <Avatar bg={withAlpha(tint, 0.2)}>
                    <CatIcon icon={categoryIcon('dean')} color={tint} />
                  </Avatar>
                }
                title={`Деканат ${d.short}`}
                subtitle={<span className="clamp2">{[d.name, d.address].filter(Boolean).join(' · ')}</span>}
                trailing={<span className="floor-badge">вне корпуса</span>}
                onClick={() => setOpenOffice(open ? null : d.id)}
              />
              {open && (
                <div className="off-map-office">
                  <DeanContacts office={{ ...d, name: '' }} showAddress />
                </div>
              )}
            </div>
          );
        })}
        {(hits || []).map((h, i) => {
          const tint = categoryTint(h.category);
          return (
            <ListTile
              key={`${h.shapeId}-${h.staffId || ''}-${i}`}
              leading={
                <Avatar bg={withAlpha(tint, 0.2)}>
                  {h.staffId ? <Icon name="person" color={tint} /> : <CatIcon icon={categoryIcon(h.category)} color={tint} />}
                </Avatar>
              }
              title={h.title}
              subtitle={<span className="clamp2">{h.subtitle}</span>}
              trailing={<span className="floor-badge">{h.level} эт.</span>}
              onClick={() => pick(h)}
            />
          );
        })}
      </div>
    </div>
  );
}
