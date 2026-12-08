import { IconButton } from '../ui/Buttons';
import { Avatar } from '../ui/ListTile';
import { Icon } from '../ui/Icon';
import { Panel } from './MapWidgets';

const range = (levels) =>
  levels.length > 1 && levels[levels.length - 1] - levels[0] === levels.length - 1
    ? `${levels[0]}–${levels[levels.length - 1]}`
    : levels.join(', ');

/**
 * Лестница или лифт: на какие этажи ведёт и быстрый переход на этаж
 * (на новом этаже эта же лестница подсвечивается — видно, где выйти).
 */
export function ShaftCard({ shaft, levels, current, onLevel, onClose }) {
  const lift = shaft.kind === 'elevator';
  const color = lift ? '#1565C0' : '#2E7D32';
  return (
    <Panel>
      <div className="panel-scroll shaft-card">
        <div className="row gap-12">
          <Avatar bg={color}>
            <Icon name={lift ? 'elevator' : 'stairs'} color="#fff" />
          </Avatar>
          <div className="grow min0">
            <div className="title-large bold">
              {lift ? 'Лифт' : 'Лестница'} {shaft.verticalId}
            </div>
            <div className="muted">
              {levels.length > 1 ? `Этажи ${range(levels)}` : 'Только этот этаж'} · сейчас {current} этаж
            </div>
          </div>
          <IconButton icon="close" onClick={onClose} title="Закрыть" />
        </div>
        {levels.length > 1 && (
          <div className="shaft-levels mt-14" role="group" aria-label="Перейти на этаж">
            {levels.map((l) => (
              <button
                type="button"
                key={l}
                className={`shaft-level ${l === current ? 'active' : ''}`}
                onClick={() => onLevel(l)}
                aria-current={l === current ? 'true' : undefined}
              >
                {l !== current && <Icon name={l > current ? 'arrow_upward' : 'arrow_downward'} size={16} />}
                {l}
              </button>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}
