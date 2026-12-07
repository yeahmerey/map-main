import { routeKey } from '../../services/recentRoutes';
import { IconButton, TextButton } from '../ui/Buttons';
import { Icon } from '../ui/Icon';
import { Panel } from './MapWidgets';

const GREEN = '#2E9D57';

/** Строка недавнего маршрута: «365 → 444», под ней этажи и цель. */
export function RecentRouteRow({ r, onOpen, onRemove }) {
  return (
    <div className="recent-row" role="button" tabIndex={0} onClick={() => onOpen(r)} onKeyDown={(e) => e.key === 'Enter' && onOpen(r)}>
      <Icon name="history" size={20} color="var(--md-on-surface-variant)" />
      <div className="grow min0">
        <div className="recent-pair ellipsis">
          {r.from.short} <span className="recent-arrow">→</span> {r.to.short}
        </div>
        <div className="recent-sub ellipsis">
          {r.from.level} эт. → {r.to.level} эт. · {r.to.title}
        </div>
      </div>
      <button
        type="button"
        className="recent-remove"
        title="Убрать из истории"
        aria-label="Убрать из истории"
        onClick={(e) => {
          e.stopPropagation();
          onRemove(r);
        }}
      >
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

/** Телефон: последние маршруты одной строкой над поиском — одно касание, и маршрут построен. */
export function RecentChips({ recent, onOpen }) {
  if (!recent.length) return null;
  return (
    <div className="recent-chips fade-in" aria-label="Недавние маршруты">
      {recent.slice(0, 5).map((r) => (
        <button type="button" key={routeKey(r)} className="recent-chip" onClick={() => onOpen(r)} title={`${r.from.title} → ${r.to.title}`}>
          <Icon name="history" size={16} />
          <span>
            {r.from.short} <span className="recent-arrow">→</span> {r.to.short}
          </span>
        </button>
      ))}
    </div>
  );
}

function Field({ letter, color, point, placeholder, onClick, onClear }) {
  return (
    <div className="planner-field">
      <button type="button" className="planner-field-btn" onClick={onClick}>
        <span className="endpoint-letter" style={{ background: color }}>
          {letter}
        </span>
        <span className={`grow ellipsis left ${point ? '' : 'muted'}`}>
          {point ? `${point.title} · ${point.level} эт.` : placeholder}
        </span>
      </button>
      {point && <IconButton icon="close" title="Очистить" onClick={onClear} />}
    </div>
  );
}

/**
 * Панель «Откуда → Куда» и последние маршруты (как в 2ГИС).
 * Маршрут строится, как только выбраны обе точки.
 */
export function RoutePlanner({ from, to, recent, onPickFrom, onPickTo, onClearFrom, onClearTo, onSwap, onOpen, onRemove, onClearAll }) {
  return (
    <Panel className="planner">
      <div className="panel-scroll">
        <div className="planner-head">
          <div className="title-medium">Маршрут</div>
        </div>
        <div className="planner-fields">
          <div className="col grow min0">
            <Field letter="A" color={GREEN} point={from} placeholder="Откуда" onClick={onPickFrom} onClear={onClearFrom} />
            <div className="planner-sep" />
            <Field letter="Б" color="var(--md-primary)" point={to} placeholder="Куда" onClick={onPickTo} onClear={onClearTo} />
          </div>
          <IconButton icon="swap_vert" title="Поменять местами" onClick={onSwap} disabled={!from && !to} />
        </div>

        <div className="row planner-recent-head">
          <div className="list-header grow">Недавние маршруты</div>
          {recent.length > 0 && (
            <TextButton className="planner-clear" onClick={onClearAll}>
              Очистить
            </TextButton>
          )}
        </div>
        {recent.length === 0 ? (
          <div className="planner-empty">Здесь появятся последние 10 маршрутов: например, 365 → 444.</div>
        ) : (
          <div className="planner-recent">
            {recent.map((r) => (
              <RecentRouteRow key={routeKey(r)} r={r} onOpen={onOpen} onRemove={onRemove} />
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}
