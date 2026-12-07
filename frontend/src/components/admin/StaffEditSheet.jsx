import { useState } from 'react';
import { FilledButton, IconButton, TextButton } from '../ui/Buttons';
import { Autocomplete } from '../ui/Controls';
import { TextField } from '../ui/TextField';
import { floorRooms, shapeTitle } from '../../services/campus';
import { normalize } from '../../services/text';

/** Кабинет для списков: «301 · Деканат ФИТ · 3 этаж». */
export const roomOption = (level, shape) => ({ level, shape, label: `${shapeTitle(shape)} · ${level} этаж` });

export const allRooms = (floors) => floors.flatMap((f) => floorRooms(f).map((s) => roomOption(f.level, s)));

function StaffForm({ close, staff, rooms, presetRoom }) {
  const [name, setName] = useState(staff?.fullName ?? '');
  const [position, setPosition] = useState(staff?.position ?? '');
  const [dept, setDept] = useState(staff?.department ?? '');
  const [email, setEmail] = useState(staff?.email ?? '');
  const [room, setRoom] = useState(
    presetRoom ?? (staff?.roomId == null ? null : rooms.find((r) => r.shape.id === staff.roomId) ?? null),
  );
  const result = (action) => ({ action, name, position, dept, email, room });
  return (
    <div className="sheet-form">
      <div className="title-large">{staff ? 'Сотрудник' : 'Новый сотрудник'}</div>
      <TextField label="ФИО *" value={name} onChange={setName} autoCapitalize="words" />
      <TextField label="Должность" hint="Профессор, декан, лектор…" value={position} onChange={setPosition} />
      <TextField label="Школа / кафедра" hint="Школа ИТ и инженерии" value={dept} onChange={setDept} />
      <TextField label="Почта" type="email" value={email} onChange={setEmail} />
      <Autocomplete
        label="Кабинет (номер или название)"
        initial={room?.label ?? ''}
        display={(o) => o.label}
        options={(text) => {
          const q = normalize(text);
          if (!q) return [];
          return rooms.filter((r) => normalize(`${r.shape.number} ${r.shape.name}`).includes(q)).slice(0, 30);
        }}
        onSelect={setRoom}
        suffix={
          room
            ? (clear) => (
                <IconButton
                  icon="clear"
                  title="Очистить"
                  onClick={() => {
                    setRoom(null);
                    clear();
                  }}
                />
              )
            : null
        }
      />
      <div className="row mt-6">
        {staff && (
          <TextButton icon="delete_outline" className="danger" onClick={() => close(result('delete'))}>
            Удалить
          </TextButton>
        )}
        <div className="grow" />
        <FilledButton
          onClick={() => {
            if (!name.trim()) return;
            close(result('save'));
          }}
        >
          Сохранить
        </FilledButton>
      </div>
    </div>
  );
}

/** Добавить/изменить сотрудника. presetRoom — сразу привязать к кабинету. */
export async function editStaff(ui, campus, staff, presetRoom) {
  const rooms = allRooms(campus.floors);
  const r = await ui.sheet((close) => <StaffForm close={close} staff={staff} rooms={rooms} presetRoom={presetRoom} />);
  try {
    if (r?.action === 'delete' && staff) {
      await campus.deleteStaff(staff.id);
    } else if (r?.action === 'save') {
      await campus.saveStaff({
        id: staff?.id ?? crypto.randomUUID(),
        fullName: r.name.trim(),
        position: r.position.trim(),
        department: r.dept.trim(),
        email: r.email.trim(),
        level: r.room?.level ?? null,
        roomId: r.room?.shape.id ?? null,
      });
    }
  } catch (e) {
    ui.snack(`Не удалось сохранить: ${e.message}`);
  }
}
