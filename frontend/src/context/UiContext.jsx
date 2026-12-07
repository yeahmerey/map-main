import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const UiContext = createContext(null);

/**
 * Диалоги, нижние панели и уведомления — как showDialog / showModalBottomSheet / SnackBar.
 * ui.dialog(close => ...) и ui.sheet(close => ...) возвращают Promise со значением close(value);
 * закрытие кликом мимо или Esc даёт undefined.
 */
export function UiProvider({ children }) {
  const [overlays, setOverlays] = useState([]);
  const [snack, setSnack] = useState(null);
  const seq = useRef(0);
  const snackTimer = useRef(null);

  const open = useCallback(
    (kind, render, opts = {}) =>
      new Promise((resolve) => {
        const id = ++seq.current;
        const close = (value) => {
          setOverlays((list) => list.filter((o) => o.id !== id));
          resolve(value);
        };
        setOverlays((list) => [...list, { id, kind, render, close, opts }]);
      }),
    [],
  );

  const showSnack = useCallback((text) => {
    clearTimeout(snackTimer.current);
    setSnack({ text, key: Date.now() });
    snackTimer.current = setTimeout(() => setSnack(null), 4000);
  }, []);

  useEffect(() => {
    const h = (e) => {
      if (e.key !== 'Escape') return;
      setOverlays((list) => {
        const top = list[list.length - 1];
        if (top) setTimeout(() => top.close(undefined));
        return list;
      });
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, []);

  const api = useMemo(
    () => ({
      dialog: (render, opts) => open('dialog', render, opts),
      sheet: (render, opts) => open('sheet', render, opts),
      snack: showSnack,
    }),
    [open, showSnack],
  );

  return (
    <UiContext.Provider value={api}>
      {children}
      {overlays.map((o) => (
        <div
          key={o.id}
          className={`overlay overlay-${o.kind} ${o.opts.transparent ? 'transparent' : ''}`}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) e.currentTarget.dataset.down = '1';
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && e.currentTarget.dataset.down === '1') o.close(undefined);
            e.currentTarget.dataset.down = '';
          }}
        >
          {o.kind === 'sheet' ? (
            <div className="sheet" role="dialog">
              <div className="sheet-handle" />
              {o.render(o.close)}
            </div>
          ) : (
            o.render(o.close)
          )}
        </div>
      ))}
      {snack && (
        <div className="snackbar" key={snack.key} role="status">
          {snack.text}
        </div>
      )}
    </UiContext.Provider>
  );
}

export const useUi = () => useContext(UiContext);

/** Окно диалога (AlertDialog). */
export function Dialog({ title, children, actions, className = '' }) {
  return (
    <div className={`dialog ${className}`} role="dialog">
      {title && <h2 className="dialog-title">{title}</h2>}
      {children != null && <div className="dialog-content">{children}</div>}
      {actions && <div className="dialog-actions">{actions}</div>}
    </div>
  );
}
