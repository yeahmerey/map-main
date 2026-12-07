import { FilledButton, IconButton, TextButton } from '../ui/Buttons';
import { Icon } from '../ui/Icon';
import { Panel } from './MapWidgets';

const MODES = [
  ['stairs', 'По лестнице', 'stairs'],
  ['elevator', 'На лифте', 'elevator'],
];

/** Панель «Как дойти»: точки А и Б, выбор лестница/лифт, текущий шаг с кнопками Назад/Далее. */
export function RoutePanel({
  from,
  to,
  routes,
  index,
  step,
  collapsed,
  onIndex,
  onStep,
  onClose,
  onToggle,
  onChangeFrom,
  onChangeTo,
  onSwap,
}) {
  const route = routes.length ? routes[Math.min(Math.max(index, 0), routes.length - 1)] : null;
  const steps = route?.segments.length ?? 0;
  const st = Math.min(Math.max(step, 0), steps === 0 ? 0 : steps - 1);

  const stepCard = () => {
    if (!route) return <div className="error-text">Маршрут не найден</div>;
    const last = st === steps - 1;
    const seg = route.segments[st];
    const icon = seg.exitKind === 'elevator' ? 'elevator' : seg.exitKind === 'stairs' ? 'stairs' : 'flag';
    return (
      <div className="step-card">
        <div className="row gap-6">
          <Icon name={icon} size={20} />
          <span className="bold">
            Шаг {st + 1} из {steps} · {seg.level} этаж
          </span>
        </div>
        <div className="step-text">{route.steps[st]}</div>
        <div className="row">
          <TextButton icon="arrow_back" disabled={st <= 0} onClick={() => onStep(st - 1)}>
            Назад
          </TextButton>
          <div className="grow" />
          <FilledButton
            icon={last ? 'check' : 'arrow_forward'}
            iconEnd
            onClick={last ? onClose : () => onStep(st + 1)}
          >
            {last ? 'Я на месте' : 'Далее'}
          </FilledButton>
        </div>
      </div>
    );
  };

  if (collapsed) {
    return (
      <Panel>
        <div className="route-collapsed">
          <div className="row">
            <div className="grow bold fs16">
              {route?.minutes ?? '–'} мин · {to.short}
            </div>
            <IconButton icon="expand_less" onClick={onToggle} title="Развернуть" />
            <IconButton icon="close" onClick={onClose} title="Закрыть" />
          </div>
          {stepCard()}
        </div>
      </Panel>
    );
  }

  const option = ([mode, label, icon]) => {
    const r = routes.find((x) => x.mode === mode) ?? null;
    const selected = r != null && route === r;
    return (
      <button
        type="button"
        key={mode}
        className={`route-option ${selected ? 'selected' : ''}`}
        disabled={!r}
        onClick={() => r && onIndex(routes.indexOf(r))}
      >
        <Icon name={icon} color={r ? 'var(--md-primary)' : 'var(--md-outline)'} />
        <div className="grow left">
          <div className="bold" style={r ? undefined : { color: 'var(--md-outline)' }}>
            {label}
          </div>
          <div className="fs13" style={{ color: r ? 'var(--md-on-surface-variant)' : 'var(--md-outline)' }}>
            {r ? `${r.minutes} мин` : 'нет лифта'}
          </div>
        </div>
      </button>
    );
  };

  const endpoint = (letter, color, p, onClick) => (
    <button type="button" className="endpoint" onClick={onClick}>
      <span className="endpoint-letter" style={{ background: color }}>
        {letter}
      </span>
      <span className="grow ellipsis left">
        {p.title} · {p.level} эт.
      </span>
      <Icon name="edit" size={16} color="var(--md-outline)" />
    </button>
  );

  return (
    <Panel>
      <div className="panel-scroll route-panel">
        <div className="row">
          <div className="title-large bold">Как дойти</div>
          <div className="grow" />
          <IconButton icon="swap_vert" title="Поменять местами" onClick={onSwap} />
          <IconButton icon="expand_more" title="Свернуть" onClick={onToggle} />
          <IconButton icon="close" title="Закрыть" onClick={onClose} />
        </div>
        {endpoint('A', '#2E9D57', from, onChangeFrom)}
        {endpoint('Б', 'var(--md-primary)', to, onChangeTo)}
        <div className="h8" />
        {from.level !== to.level ? (
          <>
            <div className="row gap-8">{MODES.map(option)}</div>
            <div className="h8" />
          </>
        ) : route ? (
          <>
            <div className="muted">
              {from.level} этаж · ~{Math.round(route.meters)} м · {route.minutes} мин
            </div>
            <div className="h8" />
          </>
        ) : null}
        {stepCard()}
      </div>
    </Panel>
  );
}
