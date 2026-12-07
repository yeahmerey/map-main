import { useState } from 'react';
import { FilledButton, TextButton } from '../ui/Buttons';
import { ActionChip, SegmentedButton, Select, Slider } from '../ui/Controls';
import { CatIcon, Icon } from '../ui/Icon';
import { ListTile } from '../ui/ListTile';
import { TextField } from '../ui/TextField';
import { Dialog } from '../../context/UiContext';
import { useCampus } from '../../context/CampusContext';
import { useUi } from '../../context/UiContext';
import { CATEGORIES, NODE_KIND_LABELS, isVertical } from '../../services/campus';
import { categoryIcon } from '../../services/categoryStyle';
import { editStaff, roomOption } from './StaffEditSheet';

/** Диалог с одним полем. Возвращает строку или undefined. */
export function TextDialog({ close, title, hint, initial = '' }) {
  const [v, setV] = useState(initial);
  return (
    <Dialog
      title={title}
      actions={
        <>
          <TextButton onClick={() => close()}>Отмена</TextButton>
          <FilledButton onClick={() => close(v.trim())}>OK</FilledButton>
        </>
      }
    >
      <TextField hint={hint} value={v} onChange={setV} autoFocus onEnter={() => close(v.trim())} />
    </Dialog>
  );
}

/** Тип (лестница/лифт), ID шахты и подпись. Одинаковый ID на разных этажах = связь между этажами. */
export function VerticalDialog({ close, existing, preset = 'stairs', ids }) {
  const [kind, setKind] = useState(existing && isVertical(existing.kind) ? existing.kind : preset);
  const [id, setId] = useState(existing?.verticalId ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  return (
    <Dialog
      title="Лестница или лифт"
      actions={
        <>
          <TextButton onClick={() => close()}>Отмена</TextButton>
          <FilledButton
            onClick={() => {
              if (!id.trim()) return;
              close([kind, id.trim(), name.trim()]);
            }}
          >
            OK
          </FilledButton>
        </>
      }
    >
      <div className="col gap-12">
        <SegmentedButton
          value={kind}
          onChange={setKind}
          segments={[
            { value: 'stairs', label: 'Лестница', icon: 'stairs' },
            { value: 'elevator', label: 'Лифт', icon: 'elevator' },
          ]}
        />
        <TextField
          label="ID шахты"
          helper="Одинаковый ID на разных этажах = это одна лестница"
          value={id}
          onChange={setId}
        />
        {ids.length > 0 && (
          <div className="chips no-pad">
            {ids.map((x) => (
              <ActionChip key={x} label={x} onClick={() => setId(x)} />
            ))}
          </div>
        )}
        <TextField label="Подпись (необязательно)" value={name} onChange={setName} />
      </div>
    </Dialog>
  );
}

/** Действия с точкой графа. */
export function NodeSheet({ close, node, links }) {
  return (
    <div className="sheet-list">
      <ListTile
        leading={<Icon name="radio_button_checked" />}
        title={NODE_KIND_LABELS[node.kind] + (node.verticalId != null ? ` · ${node.verticalId}` : '')}
        subtitle={`Связей: ${links}${node.name ? ` · ${node.name}` : ''}`}
      />
      {isVertical(node.kind) && (
        <ListTile leading={<Icon name="edit" />} title="Изменить лестницу/лифт" onClick={() => close('vertical')} />
      )}
      {node.kind === 'entrance' && <ListTile leading={<Icon name="edit" />} title="Переименовать" onClick={() => close('rename')} />}
      <ListTile leading={<Icon name="timeline" />} title="Продолжить коридор от этой точки" onClick={() => close('chain')} />
      <ListTile leading={<Icon name="link_off" />} title="Удалить все связи точки" onClick={() => close('unlink')} />
      <ListTile
        leading={<Icon name="delete_outline" color="var(--md-error)" />}
        title="Удалить точку"
        onClick={() => close('delete')}
      />
    </div>
  );
}

export function BuildingSheet({ close }) {
  return (
    <div className="sheet-list">
      <ListTile leading={<Icon name="domain" />} title="Часть здания (стены)" />
      <ListTile leading={<Icon name="delete_outline" color="var(--md-error)" />} title="Удалить" onClick={() => close(true)} />
    </div>
  );
}

/**
 * Свойства помещения. Поля пишутся в draft — изменения применяются, даже если панель закрыли мимо.
 * Возвращает 'save' | 'delete' | 'door' | undefined.
 */
export function RoomSheet({ close, draft, shape, level, hasDoor }) {
  const c = useCampus();
  const ui = useUi();
  const [number, setNumber] = useState(draft.number);
  const [name, setName] = useState(draft.name);
  const [desc, setDesc] = useState(draft.description);
  const [cat, setCat] = useState(draft.category);
  const upd = (k, set) => (v) => {
    draft[k] = v;
    set(v);
  };
  const staff = c.staffIn(shape.id);
  return (
    <div className="sheet-form">
      <div className="title-large">Помещение</div>
      <div className="row gap-10 align-start">
        <div style={{ width: 110, flex: 'none' }}>
          <TextField label="Номер" value={number} onChange={upd('number', setNumber)} />
        </div>
        <div className="grow min0">
          <Select
            label="Тип"
            value={cat}
            onChange={upd('category', setCat)}
            options={CATEGORIES.map(([v, label]) => ({ value: v, label, icon: <CatIcon icon={categoryIcon(v)} size={18} /> }))}
          />
        </div>
      </div>
      <TextField label="Название" hint="Деканат Школы ИТ и инженерии" value={name} onChange={upd('name', setName)} />
      <TextField
        label="Описание"
        hint="Часы приёма, что здесь находится…"
        multiline
        rows={2}
        maxRows={4}
        value={desc}
        onChange={upd('description', setDesc)}
      />
      <div className="title-small mt-4">Кто здесь работает</div>
      {staff.map((p) => (
        <ListTile
          key={p.id}
          className="flush"
          leading={<Icon name="person" />}
          title={p.fullName}
          subtitle={p.position || undefined}
          onClick={() => editStaff(ui, c, p)}
        />
      ))}
      <div>
        <TextButton icon="person_add_alt" onClick={() => editStaff(ui, c, null, roomOption(level, shape))}>
          Добавить преподавателя в этот кабинет
        </TextButton>
      </div>
      <div className="divider" />
      <ListTile
        className="flush"
        leading={
          <Icon
            name="sensor_door"
            outlined={!hasDoor}
            color={hasDoor ? '#4CAF50' : 'var(--md-error)'}
          />
        }
        title={hasDoor ? 'Дверь привязана к коридору' : 'Дверь не указана'}
        subtitle="От этой точки строится маршрут"
        trailing={<TextButton onClick={() => close('door')}>Указать</TextButton>}
      />
      <div className="row">
        <TextButton icon="delete_outline" className="danger" onClick={() => close('delete')}>
          Удалить
        </TextButton>
        <div className="grow" />
        <FilledButton onClick={() => close('save')}>Готово</FilledButton>
      </div>
    </div>
  );
}

export function SettingsDialog({ close, floor }) {
  const [title, setTitle] = useState(floor.title);
  const [mpu, setMpu] = useState(String(floor.metersPerUnit));
  const [w, setW] = useState(String(Math.round(floor.width)));
  const [h, setH] = useState(String(Math.round(floor.height)));
  return (
    <Dialog
      title="Настройки этажа"
      actions={
        <>
          <TextButton onClick={() => close()}>Отмена</TextButton>
          <FilledButton onClick={() => close({ title, mpu, w, h })}>OK</FilledButton>
        </>
      }
    >
      <div className="col gap-8">
        <TextField label="Название" value={title} onChange={setTitle} />
        <TextField
          label="Метров в 1 единице холста"
          helper="Нужно для расчёта минут в пути"
          inputMode="decimal"
          value={mpu}
          onChange={setMpu}
        />
        <div className="row gap-8">
          <TextField label="Ширина" value={w} onChange={setW} className="grow" />
          <TextField label="Высота" value={h} onChange={setH} className="grow" />
        </div>
      </div>
    </Dialog>
  );
}

/** Фото-подложка: прозрачность, масштаб, сдвиг. */
export function BackdropSheet({ getBg, setBg, onPick, floor }) {
  const [, force] = useState(0);
  const b = getBg();
  const upd = (patch) => {
    setBg(patch === null ? null : { ...getBg(), ...patch });
    force((x) => x + 1);
  };
  const slider = (label, v, min, max, on) => (
    <div className="row slider-row">
      <div style={{ width: 100 }}>{label}</div>
      <div className="grow">
        <Slider value={v} min={min} max={max} onChange={on} />
      </div>
    </div>
  );
  return (
    <div className="sheet-form">
      <div className="row">
        <div className="title-medium">Фото-подложка</div>
        <div className="grow" />
        <TextButton onClick={() => onPick(() => force((x) => x + 1))}>{b ? 'Заменить' : 'Выбрать фото'}</TextButton>
        {b && (
          <button type="button" className="icon-btn" onClick={() => upd(null)} aria-label="Удалить">
            <Icon name="delete_outline" />
          </button>
        )}
      </div>
      {!b ? (
        <div className="pad8">
          Загрузите фото или скриншот плана этажа — по нему удобно обводить комнаты. Фото видно только в редакторе, пока он
          открыт.
        </div>
      ) : (
        <>
          {slider('Прозрачность', b.opacity, 0.05, 1, (v) => upd({ opacity: v }))}
          {slider('Масштаб', b.scale, 0.2, 6, (v) => upd({ scale: v }))}
          {slider('Сдвиг X', b.left, -floor.width, floor.width, (v) => upd({ left: v }))}
          {slider('Сдвиг Y', b.top, -b.height * b.scale, floor.height, (v) => upd({ top: v }))}
        </>
      )}
    </div>
  );
}
