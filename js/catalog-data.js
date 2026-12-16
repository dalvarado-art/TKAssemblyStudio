// Catálogo inicial de TK Assembly Studio.
// Las piezas se incorporarán progresivamente como componentes de hardware.
// Se conserva KNEX_COLORS como nombre de exportación por compatibilidad con
// el generador de manuales heredado; no representa piezas K'NEX.
export const KNEX_COLORS = [
  { name: 'Azul Tecnikids', hex: '#567DF6' },
  { name: 'Coral', hex: '#ED6762' },
  { name: 'Verde', hex: '#13D18D' },
  { name: 'Amarillo', hex: '#FFE870' },
  { name: 'Grafito', hex: '#2F3644' },
  { name: 'Blanco', hex: '#F8FAFC' },
  { name: 'Negro', hex: '#181C24' }
];

export const HARDWARE_CATEGORIES = [
  'Actuadores',
  'Sensores',
  'Placas',
  'Impresiones 3D',
  'MDF',
  'Tornillería',
  'Otros'
];

// Se mantienen ambos exports para que los módulos actuales arranquen sin
// cargar catálogos ni geometrías de K'NEX heredadas.
export const PRELOADED_PARTS = [];
export const KID_KNEX_PARTS = [];
