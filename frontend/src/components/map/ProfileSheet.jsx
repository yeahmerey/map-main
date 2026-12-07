import { useAuth } from '../../context/AuthContext';
import { Icon } from '../ui/Icon';
import { Avatar, ListTile } from '../ui/ListTile';

/** Нижняя панель профиля: имя, роль, админ-панель, выход. */
export function ProfileSheet({ close, onAdmin }) {
  const auth = useAuth();
  const u = auth.user;
  if (!u) return null;
  const letter = [...(u.name || u.email)][0]?.toUpperCase() ?? '?';
  return (
    <div className="sheet-list">
      <ListTile
        threeLine
        leading={<Avatar>{letter}</Avatar>}
        title={u.name || 'Без имени'}
        subtitle={
          <>
            {u.email}
            <br />
            {u.roleLabel}
            {auth.isDemo ? ' · демо-режим' : ''}
          </>
        }
      />
      {u.isAdmin && (
        <ListTile
          leading={<Icon name="admin_panel_settings" />}
          title="Админ-панель"
          subtitle="Планы этажей, кабинеты, преподаватели"
          onClick={() => {
            close();
            onAdmin();
          }}
        />
      )}
      <ListTile
        leading={<Icon name="logout" />}
        title="Выйти"
        onClick={() => {
          close();
          auth.service.signOut();
        }}
      />
    </div>
  );
}
