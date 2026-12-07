import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilledButton, TextButton } from '../../components/ui/Buttons';
import { AppBar } from '../../components/ui/Controls';
import { Icon } from '../../components/ui/Icon';
import { Avatar, ListTile } from '../../components/ui/ListTile';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../../context/AuthContext';
import { useCampus } from '../../context/CampusContext';
import { Dialog, useUi } from '../../context/UiContext';
import { floorRooms } from '../../services/campus';

function NewFloorDialog({ close }) {
  const [v, setV] = useState('');
  const submit = () => close(/^[+-]?\d+$/.test(v.trim()) ? parseInt(v.trim(), 10) : null);
  return (
    <Dialog
      title="Новый этаж"
      actions={
        <>
          <TextButton onClick={() => close()}>Отмена</TextButton>
          <FilledButton onClick={submit}>Создать</FilledButton>
        </>
      }
    >
      <TextField label="Номер этажа (например, 6 или -1)" value={v} onChange={setV} inputMode="numeric" autoFocus onEnter={submit} />
    </Dialog>
  );
}

export function AdminHomePage() {
  const c = useCampus();
  const auth = useAuth();
  const ui = useUi();
  const navigate = useNavigate();

  const addFloor = async () => {
    const level = await ui.dialog((close) => <NewFloorDialog close={close} />);
    if (level == null) return;
    if (c.floor(level)) {
      ui.snack(`Этаж ${level} уже есть`);
      return;
    }
    const base = c.floors[0];
    try {
      await c.saveFloor({
        level,
        title: `${level} этаж`,
        width: base?.width ?? 1160,
        height: base?.height ?? 1180,
        metersPerUnit: base?.metersPerUnit ?? 0.145,
        shapes: [],
        nodes: [],
        edges: [],
      });
    } catch (e) {
      ui.snack(`Не удалось сохранить: ${e.message}`);
    }
  };

  const resetSeed = async () => {
    const ok = await ui.dialog((close) => (
      <Dialog
        title="Восстановить исходные планы?"
        actions={
          <>
            <TextButton onClick={() => close(false)}>Отмена</TextButton>
            <FilledButton onClick={() => close(true)}>Заменить</FilledButton>
          </>
        }
      >
        Все этажи будут заменены планами из приложения. Ваши правки на этажах пропадут. Преподаватели не удаляются, но
        их привязка к кабинетам может сбиться.
      </Dialog>
    ));
    if (ok !== true) return;
    try {
      await c.importSeed();
      ui.snack('Планы восстановлены');
    } catch (e) {
      ui.snack(`Не удалось: ${e.message}`);
    }
  };

  return (
    <div className="page">
      <AppBar title="Админ-панель" onBack={() => navigate('/')} />
      <div className="page-body">
        <div className="section-title">Планы этажей</div>
        {c.floors.map((f) => (
          <ListTile
            key={f.level}
            leading={<Avatar>{f.level}</Avatar>}
            title={f.title}
            subtitle={`Помещений: ${floorRooms(f).length} · точек маршрута: ${f.nodes.length}`}
            trailing={<Icon name="edit" />}
            onClick={() => navigate(`/admin/floors/${f.level}`)}
          />
        ))}
        <ListTile
          leading={
            <Avatar>
              <Icon name="add" />
            </Avatar>
          }
          title="Добавить этаж"
          onClick={addFloor}
        />
        <div className="divider" />
        <ListTile
          leading={<Icon name="badge" outlined />}
          title="Преподаватели и сотрудники"
          subtitle={`${c.staff.length} чел. · привязка к кабинетам`}
          onClick={() => navigate('/admin/staff')}
        />
        <ListTile
          leading={<Icon name="manage_accounts" outlined />}
          title="Пользователи и роли"
          subtitle={auth.isDemo ? 'Доступно после подключения Firebase' : 'Назначить администраторов'}
          disabled={auth.isDemo}
          onClick={() => navigate('/admin/users')}
        />
        <div className="divider" />
        <ListTile
          leading={<Icon name="restore" color="var(--md-error)" />}
          title="Восстановить исходные планы KBTU"
          subtitle="Заменить все этажи планами из приложения"
          onClick={resetSeed}
        />
      </div>
    </div>
  );
}
