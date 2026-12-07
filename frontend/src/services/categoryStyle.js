// Цвет и иконка для категории места (как в прежнем приложении).
// Иконка: [имя значка Material Icons, true — контурный вариант].

const ICONS = {
  classroom: ['class', true],
  lecture: ['school', true],
  lab: ['computer', false],
  office: ['person_outline', false],
  dean: ['account_balance', true],
  wc: ['wc', false],
  wcMale: ['man', false],
  wcFemale: ['woman', false],
  food: ['restaurant', false],
  coffee: ['local_cafe', false],
  water: ['water_drop', true],
  library: ['local_library', true],
  coworking: ['groups', true],
  medical: ['medical_services', true],
  hall: ['meeting_room', true],
  service: ['lock_outline', false],
  other: ['place', true],
};

const TINTS = {
  wc: '#E57399',
  wcMale: '#4F8FE0',
  wcFemale: '#E5739F',
  food: '#F2A541',
  coffee: '#8D5B3E',
  water: '#4FC3F7',
  library: '#8D6E63',
  coworking: '#66BB6A',
  medical: '#E57373',
  dean: '#7E57C2',
  office: '#26A69A',
  lecture: '#5C6BC0',
  lab: '#29B6F6',
  hall: '#AED581',
  service: '#9E9E9E',
  classroom: '#90A4AE',
  other: '#90A4AE',
};

export const categoryIcon = (c) => ICONS[c] ?? ICONS.other;
export const categoryTint = (c) => TINTS[c] ?? TINTS.other;

/** Категории, которые на карте показываются иконкой, а не номером. */
const ICON_ON_MAP = new Set(['wc', 'wcMale', 'wcFemale', 'food', 'coffee', 'water', 'library', 'coworking', 'medical', 'dean']);
export const showsIcon = (c) => ICON_ON_MAP.has(c);

/** Цвет #RRGGBB с прозрачностью alpha. */
export function withAlpha(hex, alpha) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
