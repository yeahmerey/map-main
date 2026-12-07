import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppBar, Switch } from '../../components/ui/Controls';
import { ListTile } from '../../components/ui/ListTile';
import { CenterSpinner } from '../../components/ui/Spinner';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../../context/AuthContext';
import { useUi } from '../../context/UiContext';
import { api } from '../../services/api';

/** Список пользователей и назначение администраторов (только с Firebase). */
export function UsersPage() {
  const me = useAuth().user;
  const ui = useUi();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    api
      .users()
      .then((u) => {
        setUsers(u);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const toggle = async (u, v) => {
    const role = v ? 'admin' : 'student';
    setUsers((list) => list.map((x) => (x.uid === u.uid ? { ...x, role } : x)));
    try {
      await api.setRole(u.uid, role);
    } catch (e) {
      ui.snack(e.message);
    }
    load();
  };

  const nq = q.trim().toLowerCase();
  const list = (users || []).filter((u) => !nq || `${u.email} ${u.name}`.toLowerCase().includes(nq));

  return (
    <div className="page">
      <AppBar title="Пользователи и роли" onBack={() => navigate('/admin')} />
      <div className="pad12">
        <TextField prefixIcon="search" hint="Поиск по почте или имени" value={q} onChange={setQ} />
      </div>
      {error && !users ? (
        <div className="center-fill pad24 center-text">Ошибка: {error}</div>
      ) : !users ? (
        <CenterSpinner />
      ) : (
        <div className="page-body">
          {list.map((u) => {
            const isAdmin = u.role === 'admin';
            const isMe = u.uid === me?.uid;
            return (
              <ListTile
                key={u.uid}
                title={u.name || u.email}
                subtitle={`${u.email} · ${isAdmin ? 'администратор' : 'пользователь'}`}
                // себя разжаловать нельзя, чтобы не остаться без админов
                onClick={isMe ? undefined : () => toggle(u, !isAdmin)}
                trailing={<Switch checked={isAdmin} disabled={isMe} onChange={(v) => toggle(u, v)} />}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
