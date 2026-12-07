import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { allRooms, editStaff } from '../../components/admin/StaffEditSheet';
import { AppBar } from '../../components/ui/Controls';
import { Icon } from '../../components/ui/Icon';
import { Avatar, ListTile } from '../../components/ui/ListTile';
import { TextField } from '../../components/ui/TextField';
import { useCampus } from '../../context/CampusContext';
import { useUi } from '../../context/UiContext';
import { compareStrings, normalize } from '../../services/text';

export function StaffPage() {
  const c = useCampus();
  const ui = useUi();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const rooms = Object.fromEntries(allRooms(c.floors).map((r) => [r.shape.id, r]));
  const nq = normalize(q);
  const list = c.staff
    .filter((s) => !nq || normalize(`${s.fullName} ${s.department} ${s.position}`).includes(nq))
    .sort((a, b) => compareStrings(a.fullName, b.fullName));

  return (
    <div className="page">
      <AppBar title="Преподаватели и сотрудники" onBack={() => navigate('/admin')} />
      <div className="pad12">
        <TextField prefixIcon="search" hint="ФИО, кафедра, должность" value={q} onChange={setQ} />
      </div>
      {list.length === 0 ? (
        <div className="center-fill pad24 center-text">
          Пока никого нет. Добавьте преподавателя и укажите его кабинет — тогда его можно будет найти по фамилии на карте.
        </div>
      ) : (
        <div className="page-body pb90">
          {list.map((s) => (
            <ListTile
              key={s.id}
              leading={
                <Avatar>
                  <Icon name="person" />
                </Avatar>
              }
              title={s.fullName}
              subtitle={[s.position, s.department].filter(Boolean).concat(rooms[s.roomId]?.label ?? 'кабинет не указан').join(' · ')}
              onClick={() => editStaff(ui, c, s)}
            />
          ))}
        </div>
      )}
      <button type="button" className="fab" onClick={() => editStaff(ui, c, null)}>
        <Icon name="person_add" />
        <span>Добавить</span>
      </button>
    </div>
  );
}
