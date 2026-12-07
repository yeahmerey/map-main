import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

/** Переключатель (Switch). */
export function Switch({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className={`switch ${checked ? 'on' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        onChange?.(!checked);
      }}
    >
      <span className="switch-thumb">{checked && <Icon name="check" size={16} />}</span>
    </button>
  );
}

/** Ползунок (Slider). */
export function Slider({ value, min, max, onChange }) {
  const v = Math.min(Math.max(value, min), max);
  const pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      className="slider"
      min={min}
      max={max}
      step={(max - min) / 1000 || 1}
      value={v}
      style={{ '--pct': `${pct}%` }}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
  );
}

/** Фильтр-чип (FilterChip). */
export function FilterChip({ icon, label, selected, onClick }) {
  return (
    <button type="button" className={`chip ${selected ? 'selected' : ''}`} onClick={onClick}>
      {selected ? <Icon name="check" size={18} /> : icon}
      <span>{label}</span>
    </button>
  );
}

export function ActionChip({ label, onClick }) {
  return (
    <button type="button" className="chip" onClick={onClick}>
      <span>{label}</span>
    </button>
  );
}

/** Кнопки-сегменты (SegmentedButton) с одним выбранным. */
export function SegmentedButton({ segments, value, onChange }) {
  return (
    <div className="segmented">
      {segments.map((s) => (
        <button
          type="button"
          key={s.value}
          className={`segment ${s.value === value ? 'selected' : ''}`}
          onClick={() => onChange(s.value)}
        >
          {s.value === value ? <Icon name="check" size={18} /> : s.icon && <Icon name={s.icon} size={18} />}
          <span>{s.label}</span>
        </button>
      ))}
    </div>
  );
}

function useOutside(ref, open, close) {
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => ref.current && !ref.current.contains(e.target) && close();
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [open, close, ref]);
}

/** Выпадающий список со значками (DropdownButtonFormField). */
export function Select({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, open, () => setOpen(false));
  const cur = options.find((o) => o.value === value);
  return (
    <div className="tf tf-labeled select" ref={ref}>
      <button type="button" className="tf-box select-box" onClick={() => setOpen((o) => !o)}>
        <div className="tf-input-wrap">
          <div className="tf-input has-value select-value">
            {cur?.icon}
            <span className="ellipsis">{cur?.label}</span>
          </div>
          <label className="tf-label">{label}</label>
        </div>
        <Icon name="arrow_drop_down" className="tf-suffix-icon" />
      </button>
      {open && (
        <div className="menu select-menu">
          {options.map((o) => (
            <button
              type="button"
              key={o.value}
              className={`menu-item ${o.value === value ? 'active' : ''}`}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
            >
              {o.icon}
              <span className="ellipsis">{o.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Меню по кнопке «⋮» (PopupMenuButton). Пункт: {value, label, checked?}. */
export function PopupMenu({ items, onSelect, icon = 'more_vert' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, open, () => setOpen(false));
  return (
    <div className="popup" ref={ref}>
      <button type="button" className="icon-btn" onClick={() => setOpen((o) => !o)} aria-label="Меню">
        <Icon name={icon} />
      </button>
      {open && (
        <div className="menu popup-menu">
          {items.map((it) => (
            <button
              type="button"
              key={it.value}
              className="menu-item"
              onClick={() => {
                setOpen(false);
                onSelect(it.value);
              }}
            >
              {it.checked !== undefined && (
                <Icon name="check" size={24} style={{ visibility: it.checked ? 'visible' : 'hidden' }} />
              )}
              <span>{it.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Поле с подсказками (Autocomplete). */
export function Autocomplete({ label, initial, options, display, onSelect, suffix }) {
  const [text, setText] = useState(initial || '');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, open, () => setOpen(false));
  const list = open ? options(text) : [];
  return (
    <div className="autocomplete" ref={ref}>
      <div className="tf tf-labeled">
        <div className="tf-box">
          <div className="tf-input-wrap">
            <input
              className={`tf-input ${text ? 'has-value' : ''}`}
              placeholder=" "
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
            />
            <label className="tf-label">{label}</label>
          </div>
          {suffix && <div className="tf-suffix">{suffix(() => setText(''))}</div>}
        </div>
      </div>
      {list.length > 0 && (
        <div className="menu autocomplete-menu">
          {list.map((o, i) => (
            <button
              type="button"
              key={i}
              className="menu-item"
              onClick={() => {
                setText(display(o));
                setOpen(false);
                onSelect(o);
              }}
            >
              {display(o)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Верхняя панель страницы (AppBar). */
export function AppBar({ title, onBack, actions, children }) {
  return (
    <header className="appbar">
      {onBack && (
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Назад">
          <Icon name="arrow_back" />
        </button>
      )}
      <div className={`appbar-title ${onBack ? '' : 'no-back'}`}>{children ?? title}</div>
      <div className="appbar-actions">{actions}</div>
    </header>
  );
}
