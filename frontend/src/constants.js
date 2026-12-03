// Status ids match the backend. Colors are checked for color-blind separation on the dark surface.
export const STATUSES = [
  { id: 'to-play', label: 'To play', color: 'var(--toplay)' },
  { id: 'playing', label: 'Playing', color: 'var(--playing)' },
  { id: 'beaten',  label: 'Beaten',  color: 'var(--beaten)' },
];

export const STATUS = Object.fromEntries(STATUSES.map((s) => [s.id, s]));

// Before the redesign, game-to-list links lived only in localStorage under this key.
export const LEGACY_LIST_KEY = 'gt_game_categories';
