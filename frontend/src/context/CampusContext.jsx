import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api';

const CampusContext = createContext(null);

// Как часто подтягивать изменения, сделанные другими (админ сохранил этаж и т.п.).
const POLL_MS = 30000;

function describe(e) {
  const s = `${e?.code || ''} ${e?.message || e}`;
  if (s.includes('permission-denied')) {
    return 'Нет доступа к карте. Проверьте, что почта @kbtu.kz подтверждена, или выйдите и войдите снова.';
  }
  if (s.includes('unavailable')) return 'Нет соединения с сервером. Проверьте интернет.';
  return e?.message || String(e);
}

/** Общее состояние карты: этажи и сотрудники (с сервера). */
export function CampusProvider({ children }) {
  const [floors, setFloors] = useState([]);
  const [staff, setStaff] = useState([]);
  const [deans, setDeans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const retries = useRef(0);
  const retryTimer = useRef(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const data = await api.campus();
      if (!alive.current) return;
      retries.current = 0;
      setFloors(data.floors);
      setStaff(data.staff);
      setDeans(data.deans || []);
      setError(null);
      setLoading(false);
    } catch (e) {
      if (!alive.current) return;
      setError(describe(e));
      setLoading(false);
      // токен с подтверждённой почтой мог прийти чуть позже — пробуем ещё несколько раз
      if (retries.current < 5) {
        retries.current++;
        clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(load, 2000 * retries.current);
      }
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    const t = setInterval(load, POLL_MS);
    const onFocus = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive.current = false;
      clearInterval(t);
      clearTimeout(retryTimer.current);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [load]);

  const retry = useCallback(() => {
    retries.current = 0;
    setLoading(true);
    setError(null);
    load();
  }, [load]);

  const value = useMemo(() => {
    const floor = (level) => floors.find((f) => f.level === level) ?? null;
    const officeByShape = {};
    for (const d of deans) for (const p of d.places) officeByShape[p.shapeId] ??= d;
    return {
      floors,
      staff,
      deans,
      /** Деканат, который находится в этом помещении (или null). */
      officeIn: (shapeId) => officeByShape[shapeId] ?? null,
      loading,
      error,
      retry,
      reload: load,
      floor,
      floorMap: Object.fromEntries(floors.map((f) => [f.level, f])),
      staffIn: (shapeId) => staff.filter((s) => s.roomId === shapeId),
      saveFloor: async (f) => {
        await api.saveFloor(f);
        await load();
      },
      saveStaff: async (s) => {
        await api.saveStaff(s);
        await load();
      },
      deleteStaff: async (id) => {
        await api.deleteStaff(id);
        await load();
      },
      importSeed: async () => {
        await api.importSeed();
        await load();
      },
    };
  }, [floors, staff, deans, loading, error, retry, load]);

  return <CampusContext.Provider value={value}>{children}</CampusContext.Provider>;
}

export const useCampus = () => useContext(CampusContext);
