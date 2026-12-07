import { Icon } from '../ui/Icon';

export function RoundButton({ icon, onClick, title }) {
  return (
    <button type="button" className="round-btn" onClick={onClick} aria-label={title} title={title}>
      <Icon name={icon} color="var(--md-primary)" />
    </button>
  );
}

/** Переключатель этажей; точка под номером — этаж есть в маршруте. */
export function FloorSelector({ levels, current, routeLevels, onSelect }) {
  return (
    <div className="floor-selector">
      <div className="floor-selector-scroll">
        {levels.map((l) => (
          <button
            type="button"
            key={l}
            className={`floor-item ${l === current ? 'active' : ''}`}
            onClick={() => onSelect(l)}
          >
            <span className="floor-num">
              {l}
              {routeLevels.includes(l) && <span className="floor-dot" />}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function SearchBar({ onClick }) {
  return (
    <button type="button" className="search-bar fade-in" onClick={onClick}>
      <Icon name="search" color="var(--md-on-surface-variant)" />
      <span>Аудитория, место или преподаватель</span>
    </button>
  );
}

/** Панель снизу (или слева на широком экране). */
export function Panel({ children, className = '' }) {
  return <div className={`panel fade-in ${className}`}>{children}</div>;
}
