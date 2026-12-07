import { useCampus } from '../../context/CampusContext';
import { categoryLabel, floorShape, placeTitle } from '../../services/campus';
import { categoryIcon, categoryTint, withAlpha } from '../../services/categoryStyle';
import { FilledButton, IconButton, OutlinedButton } from '../ui/Buttons';
import { Avatar } from '../ui/ListTile';
import { CatIcon, Icon } from '../ui/Icon';
import { DeanContacts } from './DeanContacts';
import { Panel } from './MapWidgets';

/** Карточка помещения: тип, описание, кто там работает, кнопки маршрута. */
export function PlaceCard({ point, onClose, onRouteTo, onRouteFrom }) {
  const c = useCampus();
  const f = c.floor(point.level);
  const shape = f ? floorShape(f, point.shapeId) : null;
  if (!shape) return null;
  const staff = c.staffIn(shape.id);
  const office = c.officeIn(shape.id);
  const category = office ? 'dean' : shape.category;
  const tint = categoryTint(category);
  return (
    <Panel>
      <div className="panel-scroll place-card">
        <div className="row gap-12">
          <Avatar bg={withAlpha(tint, 0.2)}>
            <CatIcon icon={categoryIcon(category)} color={tint} />
          </Avatar>
          <div className="grow">
            <div className="title-large bold">{placeTitle(shape, office)}</div>
            <div className="muted">
              {point.level} этаж · {categoryLabel(category)}
            </div>
          </div>
          <IconButton icon="close" onClick={onClose} title="Закрыть" />
        </div>
        {office && <DeanContacts office={office} />}
        {shape.description && <div className="mt-10 body">{shape.description}</div>}
        {staff.length > 0 && (
          <div className="mt-10">
            {staff.map((s) => (
              <div className="row gap-6 staff-row" key={s.id}>
                <Icon name="person" size={18} color="var(--md-primary)" />
                <span className="grow body">{[s.fullName, ...(s.position ? [s.position] : [])].join(' — ')}</span>
              </div>
            ))}
          </div>
        )}
        <div className="row gap-8 mt-14 pr-8">
          <FilledButton icon="directions_walk" className="grow h48" onClick={onRouteTo}>
            Маршрут сюда
          </FilledButton>
          <OutlinedButton className="h48" onClick={onRouteFrom}>
            Отсюда
          </OutlinedButton>
        </div>
      </div>
    </Panel>
  );
}
