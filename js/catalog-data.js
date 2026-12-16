export const KNEX_COLORS = [
      { name: 'Verde', hex: '#00A651' },
      { name: 'Azul', hex: '#0066B3' },
      { name: 'Rojo', hex: '#ED1C24' },
      { name: 'Amarillo', hex: '#FFD200' },
      { name: 'Blanco', hex: '#F8FAFC' },
      { name: 'Gris', hex: '#808285' },
      { name: 'Morado', hex: '#662D91' },
      { name: 'Naranja', hex: '#F37021' },
      { name: 'Negro', hex: '#1E293B' },
      { name: 'Verde Lima', hex: '#8DC63F' },
      { name: 'Celeste', hex: '#00AEEF' },
      { name: 'Beige', hex: '#D8C39E' },
      { name: 'Dorado', hex: '#D4AF37' }
    ];

export const PRELOADED_PARTS = [
      {
        id: 'preloaded_green_connector',
        name: 'Conector Verde',
        category: 'Conectores',
        colorHex: '#00A651',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/conector-verde.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 3.08], dir: [0, 0, 1] },
          { type: 'slot', pos: [-13.5, 0, 3.08], dir: [-1, 0, 0] },
          { type: 'slot', pos: [-9.546, -9.546, 3.08], dir: [-0.7071, -0.7071, 0] },
          { type: 'slot', pos: [0, -13.5, 3.08], dir: [0, -1, 0] },
          { type: 'slot', pos: [9.546, -9.546, 3.08], dir: [0.7071, -0.7071, 0] }
        ]
      },
      {
        id: 'preloaded_blue_rod',
        name: 'Eje Azul',
        category: 'Ejes',
        colorHex: '#0066B3',
        scale: 1,
        isPreloaded: true,
        autoDetectedPorts: true,
        stlUrl: 'modelos/eje-azul.stl'
      },
      {
        id: 'preloaded_purple_connector',
        name: 'Conector Morado',
        category: 'Conectores',
        colorHex: '#662D91',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/conector-morado.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 3.08], dir: [0, 0, 1] },
          { type: 'slot', pos: [-13.5, 0, 3.08], dir: [-1, 0, 0] }
        ]
      },
      {
        id: 'preloaded_grey_45_connector',
        name: 'Conector gris a 45°',
        category: 'Conectores',
        colorHex: '#808285',
        scale: 1,
        isPreloaded: true,
        fallbackProcedural: 'grey_45_connector',
        stlUrl: 'modelos/conector-gris-a-45.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 3.08], dir: [0, 0, 1] },
          { type: 'slot', pos: [-13.5, 0, 3.08], dir: [-1, 0, 0] },
          { type: 'slot', pos: [-9.546, -9.546, 3.08], dir: [-0.7071, -0.7071, 0] }
        ]
      },
      {
        id: 'preloaded_red_connector',
        name: 'Conector Rojo',
        category: 'Conectores',
        colorHex: '#ED1C24',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/conector-rojo.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 3.08], dir: [0, 0, 1] },
          { type: 'slot', pos: [-13.5, 0, 3.08], dir: [-1, 0, 0] },
          { type: 'slot', pos: [-9.546, -9.546, 3.08], dir: [-0.7071, -0.7071, 0] },
          { type: 'slot', pos: [0, -13.5, 3.08], dir: [0, -1, 0] }
        ]
      },
      {
        id: 'preloaded_green_rod',
        name: 'Eje Verde',
        category: 'Ejes',
        colorHex: '#00A651',
        scale: 1,
        isPreloaded: true,
        allowsForceFit: false,
        autoDetectedPorts: true,
        stlUrl: 'modelos/eje-verde.stl',
        ports: []
      },
      {
        id: 'preloaded_yellow_connector',
        name: 'Conector Amarillo',
        category: 'Conectores',
        colorHex: '#FFD200',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/conector-amarillo.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 3.08], dir: [0, 0, 1] },
          { type: 'slot', pos: [-13.5, 0, 3.08], dir: [-1, 0, 0] },
          { type: 'slot', pos: [-9.546, -9.546, 3.08], dir: [-0.7071, -0.7071, 0] },
          { type: 'slot', pos: [0, -13.5, 3.08], dir: [0, -1, 0] },
          { type: 'slot', pos: [9.546, -9.546, 3.08], dir: [0.7071, -0.7071, 0] },
          { type: 'slot', pos: [13.5, 0, 3.08], dir: [1, 0, 0] }
        ]
      },
         {
        id: 'preloaded_white_connector',
        name: 'Conector Blanco',
        category: 'Conectores',
        colorHex: '#F8FAFC',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/conector-blanco.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 3.08], dir: [0, 0, 1] },
          { type: 'slot', pos: [-13.5, 0, 3.08], dir: [-1, 0, 0] },
          { type: 'slot', pos: [-9.55, -9.55, 3.08], dir: [-0.7071, -0.7071, 0] },
          { type: 'slot', pos: [0, -13.5, 3.08], dir: [0, -1, 0] },
          { type: 'slot', pos: [9.55, -9.55, 3.08], dir: [0.7071, -0.7071, 0] },
          { type: 'slot', pos: [13.5, 0, 3.08], dir: [1, 0, 0] },
          { type: 'slot', pos: [9.55, 9.55, 3.08], dir: [0.7071, 0.7071, 0] },
          { type: 'slot', pos: [0, 13.5, 3.08], dir: [0, 1, 0] },
          { type: 'slot', pos: [-9.55, 9.55, 3.08], dir: [-0.7071, 0.7071, 0] }
        ]
      },
      {
        id: 'preloaded_cyan_spacer',
        name: 'Espaciador Celeste',
        category: 'Otros',
        colorHex: '#00AEEF',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/espaciador-celeste.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 1.5], dir: [0, 0, 1] },
        ]
      },
      {
        id: 'preloaded_orange_connector',
        name: 'Conector Naranja',
        category: 'Conectores',
        colorHex: '#F37021',
        scale: 1,
        isPreloaded: true,
        fallbackProcedural: 'grey_45_connector',
        stlUrl: 'modelos/conector-naranja.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 3.08], dir: [0, 0, 1] },
          { type: 'slot', pos: [-13.5, 0, 3.08], dir: [-1, 0, 0] },
          { type: 'slot', pos: [13.5, 0, 3.08], dir: [1, 0, 0] }
        ]
      },
      {
        id: 'preloaded_grey_rod',
        name: 'Eje Gris',
        category: 'Ejes',
        colorHex: '#808285',
        scale: 1,
        isPreloaded: true,
        autoDetectedPorts: true,
        stlUrl: 'modelos/eje-gris.stl',
        ports: []
      },
      {
        id: 'preloaded_flexible_green_rod',
        name: 'Eje Verde Flexible',
        category: 'Ejes',
        colorHex: '#00FF00',
        scale: 1,
        isPreloaded: true,
        isFlexible: true,
        stlUrl: 'modelos/eje-verde-flexible.stl',
        autoDetectedPorts: true,
        ports: []
      },
      {
        id: 'preloaded_red_rod',
        name: 'Eje Rojo',
        category: 'Ejes',
        colorHex: '#ED1C24',
        scale: 1,
        isPreloaded: true,
        autoDetectedPorts: true,
        stlUrl: 'modelos/eje-rojo.stl'
      },
      {
        id: 'preloaded_white_rod',
        name: 'Eje Blanco',
        category: 'Ejes',
        colorHex: '#F8FAFC',
        scale: 1,
        isPreloaded: true,
        autoDetectedPorts: true,
        stlUrl: 'modelos/eje-blanco.stl'
      },
      {
        id: 'preloaded_yellow_rod',
        name: 'Eje Amarilo',
        category: 'Ejes',
        colorHex: '#FFDE21',
        scale: 1,
        isPreloaded: true,
        autoDetectedPorts: true,
        stlUrl: 'modelos/eje-amarilo.stl'
      },
      {
        id: 'preloaded_beige_safety_clip',
        name: 'Clip Beige de Seguridad',
        category: 'Otros',
        colorHex: '#D8C39E',
        scale: 1,
        isPreloaded: true,
        rawOrientation: true,
        stlUrl: 'modelos/clip-beige-de-seguridad.stl',
        ports: [
          { type: 'slot', pos: [4.6, 3.1, 9.5], dir: [0, 0, 1] }
        ]
      },
      {
        id: 'preloaded_yellow_large_gear',
        name: 'Engrane Amarillo Grande',
        category: 'Ruedas / Engranajes',
        colorHex: '#FFD200',
        scale: 1,
        isPreloaded: true,
        rawOrientation: true,
        orientationVersion: 1,
        defaultQuaternion: [0, 0, 0, 1],
        stlUrl: 'modelos/engrane-amarillo-grande.stl',
        ports: [
          { type: 'hole', pos: [0, 0.4, 0], dir: [0, 1, 0] },
          { type: 'hole', pos: [-45, 0.4, 0], dir: [0, 1, 0] }
        ]
      },
      {
        id: 'preloaded_yellow_medium_gear',
        name: 'Engrane Amarillo Mediano',
        category: 'Ruedas / Engranajes',
        colorHex: '#FFD200',
        scale: 1,
        isPreloaded: true,
        fallbackProcedural: 'medium_gear',
        fallbackPorts: [{ type: 'hole', pos: [0, 0, 0], dir: [0, 0, 1] }],
        stlUrl: 'modelos/engrane-amarillo-mediano.stl',
        ports: [
          { type: 'hole', pos: [0.443, 3.325, 6.185], dir: [0, 0, 1] }
        ]
      },
      {
        id: 'preloaded_blue_small_gear',
        name: 'Engrane Azul Pequeño',
        category: 'Ruedas / Engranajes',
        colorHex: '#0000FF',
        scale: 1,
        isPreloaded: true,
        fallbackProcedural: 'small_gear',
        fallbackPorts: [{ type: 'hole', pos: [0, 0, 0], dir: [0, 0, 1] }],
        stlUrl: 'modelos/engrane-azul-pequeno.stl',
        ports: [
          { type: 'hole', pos: [-12.4109, 0.0876, 6.011], dir: [0, 0, 1] }
        ]
      },
         {
        id: 'preloaded_blue_connector_couple',
        name: 'Conector Azul con Acople',
        category: 'Conectores',
        colorHex: '#0066B3',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/conector-azul-con-acople.stl',
        ports: [
          { type: 'slot', pos: [-9.546, 9.546, 3.08], dir: [-0.7071, 0.7071, 0] },
          { type: 'slot', pos: [1.1, 13.5, 3.08], dir: [0, 1, 0] },
          { type: 'slot', pos: [9.546, 9.546, 3.08], dir: [0.7071, 0.7071, 0] },
          { type: 'slot', pos: [-12.2, 0, 3.08], dir: [-1, 0, 0] },
          { type: 'slot', pos: [9.546, -9.546, 3.08], dir: [0.7071, -0.7071, 0] },
          { type: 'slot', pos: [1.1, -13.5, 3.08], dir: [0, -1, 0] },
          { type: 'slot', pos: [-9.546, -9.546, 3.08], dir: [-0.7071, -0.7071, 0] },
        ]
      },
         {
        id: 'preloaded_grey_connector_couple',
        name: 'Conector Gris con Acople',
        category: 'Conectores',
        colorHex: '#808285',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/conector-gris-con-acople.stl',
        ports: [
          { type: 'hole', pos: [2, -1, 3.175], dir: [0, 0, 1] },
          { type: 'slot', pos: [-10.2, -7.9, 3.175], dir: [-1, 0, 0] },
          { type: 'slot', pos: [-6.3, 1.5, 3.175], dir: [-0.7071, 0.7071, 0] },
          { type: 'slot', pos: [3.1, 5.4, 3.175], dir: [0, 1, 0] },
          { type: 'slot', pos: [12.5, 1.5, 3.175], dir: [0.7071, 0.7071, 0] }
        ]
      },
         {
        id: 'preloaded_grey_couple',
        name: 'Acomple Gris con Gris',
        category: 'Conectores',
        colorHex: '#808285',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/acomple-gris-con-gris.stl',
        ports: [
          { type: 'hole', pos: [24.08, -1, 11.655], dir: [0, 0, 1] },
          { type: 'slot', pos: [11, -7.9, 4.705], dir: [-1, 0, 0] },
          { type: 'slot', pos: [14.65, 1.5, 4.705], dir: [-0.7071, 0.7071, 0] },
          { type: 'slot', pos: [24, 5.4, 4.705], dir: [0, 1, 0] },
          { type: 'slot', pos: [33.4, 1.5, 4.705], dir: [0.7071, 0.7071, 0] },
          { type: 'slot', pos: [37.5, -7.9, 4.705], dir: [1, 0, 0] },
          { type: 'slot', pos: [14.65, -7.9, 14.1], dir: [-0.7071, 0, 0.7071] },
          { type: 'slot', pos: [24.15, -7.9, 18], dir: [0, 0, 1] },
          { type: 'slot', pos: [33.6, -7.9, 14.1], dir: [0.7071, 0, 0.7071] },
        ]
      },
         {
        id: 'preloaded_blue_couple',
        name: 'Acomple Azul con Azul',
        category: 'Conectores',
        colorHex: '#0066B3',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/acomple-azul-con-azul.stl',
        ports: [
          { type: 'slot', pos: [-16.9, 61.095, 18.605], dir: [-1, 0, 0] },
          { type: 'slot', pos: [7.08, 61.095, 18.605], dir: [1, 0, 0] },
          
          { type: 'slot', pos: [-14, 70.641, 18.605], dir: [-0.7071, 0.7071, 0] },
          { type: 'slot', pos: [5, 70.641, 18.605], dir: [0.7071, 0.7071, 0] },
          
          { type: 'slot', pos: [-4.21, 74.595, 18.605], dir: [0, 1, 0] },
          { type: 'slot', pos: [-4.21, 47.595, 18.605], dir: [0, -1, 0] },
          
          { type: 'slot', pos: [5, 51.549, 18.605], dir: [0.7071, -0.7071, 0] }, 
          { type: 'slot', pos: [-14, 51.549, 18.605], dir: [-0.7071, -0.7071, 0] },
          
          { type: 'slot', pos: [-14, 61.095, 28.151], dir: [-0.7071, 0, 0.7071] },
          { type: 'slot', pos: [5, 61.095, 28.151], dir: [0.7071, 0, 0.7071] },
          { type: 'slot', pos: [-4.21, 61.095, 32.105], dir: [0, 0, 1] },
          { type: 'slot', pos: [-4.21, 61.095, 5.105], dir: [0, 0, -1] },
          { type: 'slot', pos: [5, 61.095, 9.059], dir: [0.7071, 0, -0.7071] },
          { type: 'slot', pos: [-14, 61.095, 9.059], dir: [-0.7071, 0, -0.7071] },

        ]
      },
      {
        id: 'preloaded_grey_blue_couple',
        name: 'Acople Gris con Azul',
        category: 'Conectores',
        colorHex: '#0066B3',
        materialColors: ['#0066B3', '#808285'],
        geometryGroups: [
          { count: 34398, materialIndex: 0 },
          { start: 34398, count: 13194, materialIndex: 1 }
        ],
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/acople-gris-con-azul.stl',
        ports: [
          { type: 'slot', pos: [43.2385, 34.152, 4.6045], dir: [-0.7071, 0.7071, 0] },
          { type: 'slot', pos: [53.8845, 38.106, 4.6045], dir: [0, 1, 0] },
          { type: 'slot', pos: [62.3305, 34.152, 4.6045], dir: [0.7071, 0.7071, 0] },
          { type: 'slot', pos: [40.5845, 24.606, 4.6045], dir: [-1, 0, 0] },
          {type: 'slot', pos: [40.5845, 24.606, 4.6045], dir: [1, 0, 0] },
          { type: 'slot', pos: [62.3305, 15.06, 4.6045], dir: [0.7071, -0.7071, 0] },
          { type: 'slot', pos: [53.8845, 11.106, 4.6045], dir: [0, -1, 0] },
          { type: 'slot', pos: [43.2385, 15.06, 4.6045], dir: [-0.7071, -0.7071, 0] },
          { type: 'hole', pos: [52.4845, 24.606, 11.653], dir: [0, 1, 0] },
          { type: 'slot', pos: [40.2845, 24.606, 4.753], dir: [-1, 0, 0] },
          { type: 'slot', pos: [44.1845, 24.606, 14.153], dir: [-0.7071, 0, 0.7071] },
          { type: 'slot', pos: [53.5845, 24.606, 18.053], dir: [0, 0, 1] },
          { type: 'slot', pos: [62.9845, 24.606, 14.153], dir: [0.7071, 0, 0.7071] }
        ]
      },
      {
        id: 'preloaded_blue_black_hinge',
        name: 'Bisagra Azul y Negra',
        category: 'Conectores',
        colorHex: '#078EC5',
        materialColors: ['#078EC5', '#20242B'],
        isPreloaded: true,
        isHinge: true,
        hingeFixedVertexCount: 37386,
        hingeMovingVertexStart: 37386,
        hingeMovingVertexCount: 13314,
        hingePivotRaw: [0.12, 7.2, 3.1],
        stlUrl: 'modelos/bisagra-azul-negra.stl',
        ports: [
          { type: 'slot', pos: [0, 20.7, 3.1], dir: [0, 1, 0], hingeSide: 'fixed' },
          { type: 'slot', pos: [0, -6.3, 3.1], dir: [0, -1, 0], hingeSide: 'moving' }
        ]
      },
      {
        id: 'preloaded_jumbo_tire',
        name: 'Caucho Jumbo',
        category: 'Ruedas / Engranajes',
        colorHex: '#171717',
        materialOptions: { roughness: 0.96, metalness: 0 },
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/caucho-jumbo.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 0], dir: [0, 0, 1] },
          { type: 'slot', pos: [0, 0, 0], dir: [0, 0, 1] }
        ]
      },
      {
        id: 'preloaded_medium_tire',
        name: 'Caucho Mediano',
        category: 'Ruedas / Engranajes',
        colorHex: '#171717',
        materialOptions: { roughness: 0.96, metalness: 0 },
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/caucho-mediano.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 0], dir: [0, 0, 1] },
          { type: 'slot', pos: [0, 0, 0], dir: [0, 0, 1] }
        ]
      },
      {
        id: 'preloaded_small_tire',
        name: 'Caucho Pequeño',
        category: 'Ruedas / Engranajes',
        colorHex: '#171717',
        materialOptions: { roughness: 0.96, metalness: 0 },
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/caucho-pequeno.stl',
        ports: [
          { type: 'hole', pos: [0, 0, 0], dir: [0, 0, 1] },
          { type: 'slot', pos: [0, 0, 0], dir: [0, 0, 1] }
        ]
      },
      {
        id: 'preloaded_large_pulley',
        name: 'Polea Grande',
        category: 'Ruedas / Engranajes',
        colorHex: '#808285',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/polea-grande.stl',
        ports: [
          { type: 'hole', pos: [-167.33, -2.33, 5.919], dir: [0, 0, 1] },
          { type: 'slot', pos: [-167.33, -2.33, 5.919], dir: [0, 0, -1] }
        ]
      },
      {
        id: 'preloaded_small_pulley',
        name: 'Polea Pequeña',
        category: 'Ruedas / Engranajes',
        colorHex: '#808285',
        scale: 1,
        isPreloaded: true,
        stlUrl: 'modelos/polea-pequena.stl',
        ports: [
          { type: 'hole', pos: [-156.995, 57.997, 2.9995], dir: [0, 0, 1] },
          { type: 'slot', pos: [-156.995, 57.997, 2.9995], dir: [0, 0, -1] }
        ]
      }
    ];

export const KID_KNEX_PARTS = [
  {
    id: 'kid_knex_connector_green', name: 'Conector Kid K’NEX Verde',
    category: 'Conectores', kit: 'kid-knex', colorHex: '#00A651',
    scale: 1, isPreloaded: true, _portsNormalized: true,
    stlUrl: 'modelos/Kid Knex/kid-conector-verde.stl',
    // Slots en el fondo de las ocho muescas exteriores en U.
    // Coordenadas medidas en el STL y transformadas al espacio local de la escena.
    // El agujero central conserva la calibración previamente confirmada.
    ports: [
      { type: 'hole', pos: [-0.465553, -0.0022, 0.858613], dir: [0, 1, 0] },
      { type: 'slot', pos: [0.0000, 0.0000, 19.9241], dir: [0.0000, 0, 1.0000] },
      { type: 'slot', pos: [14.1755, 0.0000, 14.1755], dir: [0.7071, 0, 0.7071] },
      { type: 'slot', pos: [20.0285, 0.0000, 0.0000], dir: [1.0000, 0, 0.0000] },
      { type: 'slot', pos: [14.1965, 0.0000, -14.1965], dir: [0.7071, 0, -0.7071] },
      { type: 'slot', pos: [0.0000, 0.0000, -20.1279], dir: [0.0000, 0, -1.0000] },
      { type: 'slot', pos: [-14.1950, 0.0000, -14.1950], dir: [-0.7071, 0, -0.7071] },
      { type: 'slot', pos: [-20.0629, 0.0000, 0.0000], dir: [-1.0000, 0, 0.0000] },
      { type: 'slot', pos: [-14.1365, 0.0000, 14.1365], dir: [-0.7071, 0, 0.7071] }
    ]
  },
  {
    id: 'kid_knex_connector_red', name: 'Conector Kid K’NEX Rojo',
    category: 'Conectores', kit: 'kid-knex', colorHex: '#E52335',
    scale: 1, isPreloaded: true, _portsNormalized: true,
    stlUrl: 'modelos/Kid Knex/kid-conector-rojo.stl',
    // Ocho ranuras exteriores con la misma calibración del conector verde.
    // Dos agujeros ciegos centrales: uno por cara, cada uno termina en su fondo.
    ports: [
      { type: 'blindHole', pos: [-0.3250, -0.4975, 0.8600], dir: [0, -1, 0] },
      { type: 'blindHole', pos: [-0.3250, 0.5025, 0.8600], dir: [0, 1, 0] },
      { type: 'slot', pos: [0.0000, 0.0000, 19.9241], dir: [0.0000, 0, 1.0000] },
      { type: 'slot', pos: [14.1755, 0.0000, 14.1755], dir: [0.7071, 0, 0.7071] },
      { type: 'slot', pos: [20.0285, 0.0000, 0.0000], dir: [1.0000, 0, 0.0000] },
      { type: 'slot', pos: [14.1965, 0.0000, -14.1965], dir: [0.7071, 0, -0.7071] },
      { type: 'slot', pos: [0.0000, 0.0000, -20.1279], dir: [0.0000, 0, -1.0000] },
      { type: 'slot', pos: [-14.1950, 0.0000, -14.1950], dir: [-0.7071, 0, -0.7071] },
      { type: 'slot', pos: [-20.0629, 0.0000, 0.0000], dir: [-1.0000, 0, 0.0000] },
      { type: 'slot', pos: [-14.1365, 0.0000, 14.1365], dir: [-0.7071, 0, 0.7071] }
    ]
  },
  { id: 'kid_knex_yellow_rod', name: 'Eje Kid K’NEX Amarillo', category: 'Ejes', kit: 'kid-knex', colorHex: '#FFD200', scale: 1, isPreloaded: true, autoDetectedPorts: true, stlUrl: 'modelos/Kid Knex/kid-eje-amarillo.stl' },
  { id: 'kid_knex_blue_rod', name: 'Eje Kid K’NEX Azul', category: 'Ejes', kit: 'kid-knex', colorHex: '#0066B3', scale: 1, isPreloaded: true, autoDetectedPorts: true, stlUrl: 'modelos/Kid Knex/kid-eje-azul.stl' },
  { id: 'kid_knex_white_rod', name: 'Eje Kid K’NEX Blanco', category: 'Ejes', kit: 'kid-knex', colorHex: '#F8FAFC', scale: 1, isPreloaded: true, autoDetectedPorts: true, stlUrl: 'modelos/Kid Knex/kid-eje-blanco.stl' },
  { id: 'kid_knex_purple_flexible_rod', name: 'Eje Kid K’NEX Morado Flexible', category: 'Ejes', kit: 'kid-knex', colorHex: '#662D91', scale: 1, isPreloaded: true, isFlexible: true, autoDetectedPorts: true, stlUrl: 'modelos/Kid Knex/kid-eje-morado-flexible.stl' },
  { id: 'kid_knex_orange_rod', name: 'Eje Kid K’NEX Naranja', category: 'Ejes', kit: 'kid-knex', colorHex: '#F37021', scale: 1, isPreloaded: true, autoDetectedPorts: true, stlUrl: 'modelos/Kid Knex/kid-eje-naranja.stl' },
  { id: 'kid_knex_red_flexible_rod', name: 'Eje Kid K’NEX Rojo Flexible', category: 'Ejes', kit: 'kid-knex', colorHex: '#ED1C24', scale: 1, isPreloaded: true, isFlexible: true, autoDetectedPorts: true, stlUrl: 'modelos/Kid Knex/kid-eje-rojo-flexible.stl' },
  { id: 'kid_knex_green_rod', name: 'Eje Kid K’NEX Verde', category: 'Ejes', kit: 'kid-knex', colorHex: '#00A651', scale: 1, isPreloaded: true, autoDetectedPorts: true, stlUrl: 'modelos/Kid Knex/kid-eje-verde.stl' },
  { id: 'kid_knex_spike', name: 'Pico Kid K’NEX', category: 'Otros', kit: 'kid-knex', colorHex: '#00A651', scale: 1, isPreloaded: true, stlUrl: 'modelos/Kid Knex/kid-pico.stl', ports: [], portsNeedCalibration: true }
];




    // =========================================================================
