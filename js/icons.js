// Iconos de categorías (24×24, trazo). Cada valor es el contenido interno del <svg>.

export const ICONS = {
  food: '<path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M18 3c-2.2 1-3.5 3.3-3.5 6.5V13H18v8"/>',
  cart: '<path d="M2.5 4h2.3l2.4 11h10.6L20 8H6.3"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
  bus: '<rect x="4.5" y="3" width="15" height="14" rx="3"/><path d="M4.5 11h15M8 17v3.5M16 17v3.5"/><circle cx="8.5" cy="14" r=".6"/><circle cx="15.5" cy="14" r=".6"/>',
  car: '<path d="M4 16.5V12l2-5h12l2 5v4.5zM4 12h16"/><circle cx="8" cy="16.5" r="2"/><circle cx="16" cy="16.5" r="2"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 7h2.5l2.5 2.5v7.5a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  home: '<path d="M3 11l9-7 9 7M5.5 9.5V20h13V9.5M10 20v-6h4v6"/>',
  bolt: '<path d="M13 2L4.5 13.5H11L10 22l9-12h-6.5z"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r=".9"/>',
  phone: '<rect x="6.5" y="2" width="11" height="20" rx="2.5"/><path d="M11 18h2"/>',
  heart: '<path d="M20.8 7.6a5 5 0 0 0-8.8-3.1 5 5 0 0 0-8.8 3.1C2.6 12.5 12 20 12 20s9.4-7.5 8.8-12.4z"/>',
  shirt: '<path d="M8 3L3 6l2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0z"/>',
  ticket: '<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14.5 7v10"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  book: '<path d="M4 5a1 1 0 0 1 1-1h5a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 5a1 1 0 0 0-1-1h-5a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
  gift: '<path d="M3 8.5h18v4H3zM5 12.5V21h14v-8.5M12 8.5V21M12 8.5C10 4.5 6.5 4.5 6.5 6.8S10 8.5 12 8.5c2 0 5.5 0 5.5-1.7S14 4.5 12 8.5z"/>',
  paw: '<path d="M7.5 16c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5-2 4-4.5 4-4.5-1.5-4.5-4z"/><circle cx="5.5" cy="10" r="1.7"/><circle cx="9.5" cy="6" r="1.7"/><circle cx="14.5" cy="6" r="1.7"/><circle cx="18.5" cy="10" r="1.7"/>',
  plane: '<path d="M21 15.5L13 11V4.5a1.5 1.5 0 0 0-3 0V11l-8 4.5V17l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-4.5l8 2.5z"/>',
  scissors: '<circle cx="6" cy="6" r="2.8"/><circle cx="6" cy="18" r="2.8"/><path d="M8.3 7.7L20 18M8.3 16.3L20 6"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>',
  coffee: '<path d="M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9.5h1a2.8 2.8 0 0 1 0 5.6h-1M7.5 2.5v3M11 2.5v3M14.5 2.5v3M5 21h12"/>',
  receipt: '<path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21zM9 8h6M9 12h6M9 16h3"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8.5 7V5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2M3 13h18"/>',
  store: '<path d="M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 12v8.5h14V12M10 20.5V15h4v5.5"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  coins: '<ellipse cx="9" cy="7" rx="6" ry="2.5"/><path d="M3 7v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V7M3 11v4c0 1.4 2.7 2.5 6 2.5"/><ellipse cx="15" cy="15" rx="6" ry="2.5"/><path d="M9 15v3c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-3"/>',
  bank: '<path d="M3 10l9-6 9 6M5.5 10v8M10 10v8M14 10v8M18.5 10v8M3 21h18"/>',
  percent: '<path d="M5 19L19 5"/><circle cx="7" cy="7" r="2.3"/><circle cx="17" cy="17" r="2.3"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  baby: '<circle cx="12" cy="8" r="4.5"/><path d="M10 8.5h.01M14 8.5h.01M10.5 10.5c.8.6 2.2.6 3 0M5 21c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/>',
  dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'
};

export const ICON_KEYS = Object.keys(ICONS);

export const COLORS = ['#ff6f59', '#e11d48', '#f97316', '#f59e0b', '#e2b007', '#84cc16', '#16a34a', '#0d9488',
  '#0ea5e9', '#0284c7', '#3b82f6', '#6366f1', '#a855f7', '#c026d3', '#ec4899', '#a16207', '#78716c', '#334155'];

export function icon(name, cls = 'ico') {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.dots}</svg>`;
}

// Iconos de interfaz
export const UI = {
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  calc: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01M8.5 19h.01M12 19h.01M15.5 19h.01"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M9.5 9.5h4a1.8 1.8 0 0 1 0 3.5h-3a1.8 1.8 0 0 0 0 3.5h4"/>',
  cal: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M4 19.5h16"/>',
  upload: '<path d="M12 15.5V4.5M7 9l5-5 5 5M4 19.5h16"/>',
  repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  week: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M7 13.5h2M11 13.5h2M15 13.5h2"/>',
  wallet: '<path d="M4 7.5a2 2 0 0 1 2-2h12v3M4 7.5V18a2 2 0 0 0 2 2h14v-11.5H6a2 2 0 0 1-2-2z"/><circle cx="16" cy="14" r="1.2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8h.01"/>',
  filter: '<path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/>',
  share: '<path d="M12 3.5v12M7.5 8L12 3.5 16.5 8M5 12v8h14v-8"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6"/>',
  cloud: '<path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.5 9.6 4.5 4.5 0 0 0 7 18.5z"/>',
  logout: '<path d="M14 4.5h4.5A1.5 1.5 0 0 1 20 6v12a1.5 1.5 0 0 1-1.5 1.5H14M10 16.5L5.5 12 10 7.5M5.5 12H15"/>'
};

export function ui(name, cls = 'ui') {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${UI[name] || ''}</svg>`;
}

export const DEFAULT_CATEGORIES = [
  ['expense', 'Comida', 'food', '#ff6f59'],
  ['expense', 'Supermercado', 'cart', '#f59e0b'],
  ['expense', 'Transporte', 'bus', '#0ea5e9'],
  ['expense', 'Auto y gasolina', 'fuel', '#3b82f6'],
  ['expense', 'Casa y renta', 'home', '#0d9488'],
  ['expense', 'Servicios', 'bolt', '#e2b007'],
  ['expense', 'Internet y teléfono', 'wifi', '#6366f1'],
  ['expense', 'Salud', 'heart', '#ec4899'],
  ['expense', 'Ropa', 'shirt', '#a855f7'],
  ['expense', 'Entretenimiento', 'ticket', '#f97316'],
  ['expense', 'Educación', 'book', '#16a34a'],
  ['expense', 'Regalos', 'gift', '#e11d48'],
  ['expense', 'Mascotas', 'paw', '#a16207'],
  ['expense', 'Viajes', 'plane', '#0284c7'],
  ['expense', 'Cuidado personal', 'scissors', '#c026d3'],
  ['expense', 'Otros gastos', 'dots', '#78716c'],
  ['income', 'Salario', 'briefcase', '#16a34a'],
  ['income', 'Negocio', 'store', '#0d9488'],
  ['income', 'Inversiones', 'trend', '#3b82f6'],
  ['income', 'Regalos recibidos', 'gift', '#ec4899'],
  ['income', 'Reembolsos', 'percent', '#f59e0b'],
  ['income', 'Otros ingresos', 'dots', '#78716c']
];
