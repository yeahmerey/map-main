import { useAuth } from '../../context/AuthContext';
import { Icon } from '../ui/Icon';
import { Avatar, ListTile } from '../ui/ListTile';
import { ThemeSwitch } from '../ui/ThemeSwitch';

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
      <div className="profile-theme">
        <div className="row gap-12 profile-theme-title">
          <Icon name="palette" color="var(--md-on-surface-variant)" />
          <span className="lt-title">Тема</span>
        </div>
        <ThemeSwitch />
      </div>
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
