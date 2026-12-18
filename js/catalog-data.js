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
  'Baterías',
  'Otros'
];

// Se mantienen ambos exports para que los módulos actuales arranquen sin
// cargar catálogos ni geometrías de K'NEX heredadas.
export const PRELOADED_PARTS = [5, 6, 10, 30].map(length => ({
  id: 'fastener_m3x' + length + '_phillips_ss', name: 'Tornillo M3 × ' + length + ' mm Phillips', category: 'Tornillería',
  ...([5, 6, 10, 30].includes(length) ? { modelPath: './modelos/tornilleria/tornillos/screw-m3' + length + '.stl' } : {}),
  description: 'Tornillo métrico M3 de acero inoxidable, cabeza Phillips, acabado plateado. Longitud nominal: ' + length + ' mm.',
  diameter: 3, nominalLength: length, headType: 'Phillips', material: 'Acero inoxidable', colorHex: '#C7CDD4',
  materialColors: ['#C7CDD4', '#59616B'], materialOptions: length === 5 ? { metalness: 0.22, roughness: 0.42 } : { metalness: 0.35, roughness: 0.32 },
  fallbackProcedural: 'm3_phillips_screw', fallbackPorts: [], rawOrientation: true, scale: 1
})).concat([{
  id: 'fastener_nut_m3', name: 'Tuerca M3', category: 'Tornillería',
  description: 'Tuerca métrica M3. Modelo 3D incorporado desde la biblioteca de tornillería.',
  modelPath: './modelos/tornilleria/tuercas/nut-m3.stl', diameter: 3,
  material: 'Metal', colorHex: '#C7CDD4', materialColors: ['#C7CDD4'],
  materialOptions: { metalness: 0.35, roughness: 0.32 },
  fallbackPorts: [], rawOrientation: true, scale: 1
}, {
  id: 'fastener_locknut_m3', name: 'Tuerca autoblocante M3', category: 'Tornillería',
  description: 'Tuerca autoblocante M3 con cuerpo metálico y anillo interior de nylon azul.',
  modelPath: './modelos/tornilleria/tuercas/locknut-m3.stl', diameter: 3,
  material: 'Acero con inserto de nylon', colorHex: '#C7CDD4',
  splitMaterialsByConnectedShells: true,
  materialColors: ['#C7CDD4', '#173B8F'],
  // El STL contiene dos cuerpos desconectados: tuerca metálica (Z 0–4)
  // e inserto de nylon (Z 2.63–3.88). La segunda isla recibe el azul.
  materialRegions: [
    { componentIndex: 1, materialIndex: 1, shape: 'box', min: [-2.1, -2.1, 2.6], max: [2.1, 2.1, 3.9] }
  ],
  materialOptions: {
    perMaterial: [
      { metalness: 0.48, roughness: 0.28 },
      { metalness: 0.02, roughness: 0.58 }
    ]
  },
  fallbackPorts: [], rawOrientation: true, scale: 1
}, {
  id: 'actuator_micro_servo_sg90',
  name: 'Micro Servo SG90',
  category: 'Actuadores',
  description: 'Micro servo de 9 g con carcasa azul translúcida y rueda superior blanca. Modelo STL de dos cuerpos independientes.',
  modelPath: './modelos/actuadores/servo.stl',
  splitMaterialsByConnectedShells: true,
  materialRegions: [
    { componentIndex: 1, materialIndex: 1, shape: 'cylinder', axis: 'z', center: [5.3, 0], radius: 2.55, min: 26.5, max: 30.1 }
  ],
  materialColors: ['#087BC1', '#F8FAFC'],
  colorHex: '#087BC1',
  materialOptions: {
    perMaterial: [
      { transparent: true, opacity: 0.82, depthWrite: false, roughness: 0.2, metalness: 0.08 },
      { transparent: false, opacity: 1, depthWrite: true, roughness: 0.72, metalness: 0 }
    ]
  },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1

}, {
  id: 'actuator_tt_dc_gearmotor',
  name: 'Motorreductor TT DC',
  category: 'Actuadores',
  description: 'Motorreductor TT DC con caja reductora amarilla, cubierta cilíndrica amarilla, motor gris, tapa negra y ejes metálicos.',
  modelPath: './modelos/actuadores/motortt.stl',
  splitMaterialsByConnectedShells: true,
  materialColors: ['#FFD629', '#BFC5CC', '#17191E', '#F8FAFC'],
  materialRegions: [
    // Eje del motor trasero: radio real aproximado del vástago, sin invadir la tapa negra.
    { componentIndex: 0, materialIndex: 3, shape: 'cylinder', axis: 'y', center: [0, 11.25], radius: 1.95, min: -47.7, max: -42.4 },
    // Eje vertical pasante: eje Z del STL, blanco en toda la pieza (incluidas las partes visibles arriba y abajo).
    { componentIndex: 0, materialIndex: 3, shape: 'cylinder', axis: 'z', center: [0, -5.9], radius: 3.5, min: 0.9, max: 21.6 },
    // Tapa negra trasera del motor.
    { componentIndex: 0, materialIndex: 2, shape: 'cylinder', axis: 'y', center: [0, 11.25], radius: 14.0, min: -42.7, max: -37.7 },
    // Cuerpo cilíndrico metálico del motor. La sección frontal queda amarilla
    // como cubierta intermedia, igual que en el motor TT de referencia.
    { componentIndex: 0, materialIndex: 1, shape: 'cylinder', axis: 'y', center: [0, 11.25], radius: 13.0, min: -37.7, max: -22.627 },
    // Soportes cuadrados perforados en ambos extremos del eje: amarillo como la carcasa.
    { componentIndex: 0, materialIndex: 0, shape: 'box', min: [-19.3, 12.5, 8.2], max: [-11.3, 17.0, 14.3] },
    { componentIndex: 0, materialIndex: 0, shape: 'box', min: [11.3, 12.5, 8.2], max: [19.3, 17.0, 14.3] },
    // El eje cilíndrico se procesa al final para mantenerlo blanco incluso dentro de los soportes.
    { componentIndex: 0, materialIndex: 3, shape: 'cylinder', axis: 'x', center: [14.7, 11.25], radius: 2.9, min: -19.2, max: 19.2 },
  ],
  colorHex: '#FFD629',
  materialOptions: {
    perMaterial: [
      { roughness: 0.38, metalness: 0.03 },
      { roughness: 0.3, metalness: 0.68 },
      { roughness: 0.4, metalness: 0.38 }
    ]
  },
  fallbackPorts: [],
  rawOrientation: true,
  modelRotation: [0, 0, -Math.PI / 2],
  scale: 1
}, {
  id: 'actuator_buzzer',
  name: 'Buzzer',
  category: 'Actuadores',
  description: 'Zumbador piezoeléctrico cilíndrico negro con dos terminales metálicos. Modelo de buzzer pasivo/activo de dos pines.',
  modelPath: './modelos/actuadores/buzzer.stl',
  material: 'Plástico y terminales metálicos',
  colorHex: '#181818',
  splitMaterialsByConnectedShells: true,
  // El STL contiene tres islas: los dos terminales (primero) y el cuerpo (tercero).
  // El índice 0 es el cuerpo negro (colorHex); el índice 1 son las patas plateadas.
  materialColors: ['#181818', '#D9DEE5'],
  // Orden de componentes por altura Z: terminal inferior, terminal superior y cuerpo.
  componentMaterials: [1, 1, 0],
  materialOptions: {
    perMaterial: [
      { metalness: 0.02, roughness: 0.72 },
      { metalness: 0.32, roughness: 0.38 }
    ]
  },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1
}, {
  id: 'actuator_led_5mm',
  name: 'LED 5 mm',
  category: 'Actuadores',
  description: 'LED estándar de 5 mm. El color de emisión se puede cambiar desde el menú de doble clic.',
  modelPath: './modelos/actuadores/led5mm.stl',
  material: 'LED',
  colorHex: '#E53935',
  materialColors: ['#E53935', '#BFC5CC'],
  splitMaterialsByConnectedShells: true,
  materialRegions: [
    // Patilla del ánodo: metal plateado, separada de la cápsula roja.
    { componentIndex: 0, materialIndex: 1, shape: 'box', min: [-1.7, -0.4, -26.5], max: [-0.9, 0.4, -2.8] },
    // Patilla del cátodo: metal plateado, separada de la cápsula roja.
    { componentIndex: 0, materialIndex: 1, shape: 'box', min: [0.9, -0.4, -26.5], max: [1.7, 0.4, -2.8] }
  ],
  quickColorOptions: [
    { name: 'Red', hex: '#E53935' },
    { name: 'Green', hex: '#16A34A' },
    { name: 'Blue', hex: '#2563EB' },
    { name: 'Yellow', hex: '#FACC15' },
    { name: 'White', hex: '#F8FAFC' },
    { name: 'Orange', hex: '#F97316' }
  ],
  materialOptions: { perMaterial: [
    { metalness: 0.02, roughness: 0.24, transparent: true, opacity: 0.92 },
    { metalness: 0.72, roughness: 0.28 }
  ] },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1
}, {
  id: 'battery_18650',
  name: 'Batería 18650',
  category: 'Baterías',
  description: 'Batería cilíndrica recargable de formato 18650. Dimensiones aproximadas: 18.3 mm de diámetro × 65 mm de largo.',
  modelPath: './modelos/Baterias/battery-18650.stl',
  material: 'Celda Li-ion',
  colorHex: '#A64D96',
  materialColors: ['#A64D96', '#C7CCD2'],
  splitMaterialsByConnectedShells: true,
  materialRegions: [
    { componentIndex: 0, materialIndex: 1, shape: 'cylinder', axis: 'z', center: [0, 0], min: 64.5, max: 65.01, radius: 4.8 },
    { componentIndex: 0, materialIndex: 1, shape: 'cylinder', axis: 'z', center: [0, 0], min: -0.01, max: 0.01, radius: 8.35 }
  ],
  materialOptions: { perMaterial: [
    { metalness: 0.12, roughness: 0.48 },
    { metalness: 0.82, roughness: 0.27 }
  ] },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1
}, {
  id: 'batteryholder_2x18650',
  name: 'Battery Holder 2 x 18650',
  category: 'Baterías',
  description: 'Portabaterías doble para dos celdas 18650. Carcasa plástica negra con resortes y contactos eléctricos metálicos plateados.',
  modelPath: './modelos/Baterias/batteryholder-18650.stl',
  material: 'Plástico y contactos metálicos',
  colorHex: '#181C24',
  materialColors: ['#181C24', '#C7CCD2'],
  splitMaterialsByConnectedShells: true,
  componentMaterials: [0, 1, 1, 1, 1, 1, 1],
  materialOptions: { perMaterial: [
    { metalness: 0.02, roughness: 0.62 },
    { metalness: 0.82, roughness: 0.27 }
  ] },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1
}, {
  id: 'batteryholder_4xaa',
  name: 'Portapilas 4 x AA',
  category: 'Baterías',
  description: 'Portapilas para cuatro baterías AA. Carcasa plástica negra con contactos y resortes metálicos plateados. Dimensiones aproximadas: 57 × 62 × 16.5 mm.',
  modelPath: './modelos/Baterias/batteryholder-4xAA.stl',
  material: 'Plástico y contactos metálicos',
  colorHex: '#181C24',
  splitMaterialsByConnectedShells: true,
  // La carcasa es la primera isla del STL; las demás islas son contactos,
  // terminales y resortes, que se muestran en acabado metálico plateado.
  materialColors: ['#181C24', '#C7CCD2'],
  componentMaterials: [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  materialOptions: {
    perMaterial: [
      { metalness: 0.02, roughness: 0.62 },
      { metalness: 0.82, roughness: 0.27 }
    ]
  },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1
}, {
  id: 'protoboard_400',
  name: 'Protoboard 400 puntos',
  category: 'Otros',
  description: 'Protoboard de 400 puntos con canal central y rieles laterales de alimentación positivo y negativo.',
  modelPath: './modelos/Otros/protoboard-400.stl',
  material: 'Plástico blanco y marcadores de alimentación',
  colorHex: '#F5F3E9',
  materialColors: ['#F5F3E9'],
  surfaceOverlays: [
    // Rieles de alimentación: rojo (+) y azul (−), aplicados como bandas continuas sobre la cara superior.
    // El STL se centra en getPartGeometry: centro original [0.75, 0.75, 3.775].
    // Estas coordenadas ya están expresadas en el espacio local centrado de la malla.
    { name: 'rail-positive-top', color: '#E53935', position: [-0.75, 23.55, 4.80], size: [78, 0.55, 0.04] },
    { name: 'rail-negative-top', color: '#2563EB', position: [-0.75, 17.95, 4.80], size: [78, 0.55, 0.04] },
    { name: 'rail-positive-bottom', color: '#E53935', position: [-0.75, -19.45, 4.80], size: [78, 0.55, 0.04] },
    { name: 'rail-negative-bottom', color: '#2563EB', position: [-0.75, -25.05, 4.80], size: [78, 0.55, 0.04] }
  ],
  materialOptions: { perMaterial: [
    { metalness: 0.0, roughness: 0.72 },
    { metalness: 0.0, roughness: 0.58 },
    { metalness: 0.0, roughness: 0.58 }
  ] },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1
}, {
  id: 'wheel_tt_66mm',
  name: 'Rueda para motor TT 66 mm',
  category: 'Otros',
  description: 'Rueda para motorreductor TT con neumático de caucho negro y rin amarillo. Diámetro exterior aproximado de 66 mm, ancho de 28.5 mm y alojamiento central para eje.',
  modelPath: './modelos/Otros/wheel-tt.stl',
  material: 'Caucho y plástico',
  colorHex: '#202124',
  splitMaterialsByConnectedShells: true,
  materialColors: ['#202124', '#F4D000'],
  // La malla viene como una sola isla. Se colorea el cubo y los radios
  // amarillos por región radial, conservando el neumático exterior negro.
  materialRegions: [
    { componentIndex: 0, materialIndex: 1, shape: 'cylinder', axis: 'z', center: [0, 0], radius: 25.8, min: -15.5, max: 13.0 }
  ],
  materialOptions: {
    perMaterial: [
      { metalness: 0.0, roughness: 0.88 },
      { metalness: 0.0, roughness: 0.48 }
    ]
  },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1
}, {
  id: 'sensor_hc_sr04',
  name: 'Sensor ultrasónico HC-SR04',
  category: 'Sensores',
  description: 'Módulo ultrasónico HC-SR04 con placa electrónica azul, dos transductores cilíndricos blancos con rejillas oscuras, resonador ovalado y cuatro pines metálicos. Modelo STL original.',
  modelPath: './modelos/sensores/hc-sr04.stl',
  material: 'PCB, plástico y contactos metálicos',
  colorHex: '#0876A5',
  materialColors: ['#0876A5', '#D9DEE2', '#263746', '#E9E3D2', '#C7CCD2', '#171C22', '#F1F2E9'],
  splitMaterialsByConnectedShells: true,
  materialRegions: [
    // Centros reales de los transductores: X=23.5/47.5, Y≈68.4; ejes longitudinales Z.
    // Se amplía el radio para incluir las caras triangulares exteriores del STL.
    // El inicio en Z=5.8 evita colorear la PCB, que queda debajo de los cilindros.
    { componentIndex: 0, materialIndex: 1, shape: 'cylinder', axis: 'z', center: [23.5, 68.4], radius: 10.8, min: 5.8, max: 19.91, maxAbsNormalZ: 0.72 },
    { componentIndex: 0, materialIndex: 1, shape: 'cylinder', axis: 'z', center: [47.5, 68.4], radius: 10.8, min: 5.8, max: 19.91, maxAbsNormalZ: 0.72 },
    // Rejillas oscuras de las caras frontales.
    { componentIndex: 0, materialIndex: 2, shape: 'cylinder', axis: 'z', center: [23.5, 68.4], radius: 7.7, min: 18.0, max: 19.91 },
    { componentIndex: 0, materialIndex: 2, shape: 'cylinder', axis: 'z', center: [47.5, 68.4], radius: 7.7, min: 18.0, max: 19.91 },
    // Resonador central.
    { componentIndex: 0, materialIndex: 3, shape: 'box', min: [30.5, 73.0, 5.8], max: [40.5, 77.81, 19.91] },
    // Cuatro terminales metálicos.
    { componentIndex: 0, materialIndex: 4, shape: 'box', min: [30.5, 53.0, 0.0], max: [31.8, 60.2, 3.2] },
    { componentIndex: 0, materialIndex: 4, shape: 'box', min: [33.3, 53.0, 0.0], max: [34.6, 60.2, 3.2] },
    { componentIndex: 0, materialIndex: 4, shape: 'box', min: [36.3, 53.0, 0.0], max: [37.6, 60.2, 3.2] },
    { componentIndex: 0, materialIndex: 4, shape: 'box', min: [39.3, 53.0, 0.0], max: [40.6, 60.2, 3.2] },
    // Bases aislantes de los pines.
    { componentIndex: 0, materialIndex: 5, shape: 'box', min: [30.3, 58.2, 0.0], max: [31.9, 60.0, 1.8] },
    { componentIndex: 0, materialIndex: 5, shape: 'box', min: [33.1, 58.2, 0.0], max: [34.7, 60.0, 1.8] },
    { componentIndex: 0, materialIndex: 5, shape: 'box', min: [36.1, 58.2, 0.0], max: [37.7, 60.0, 1.8] },
    { componentIndex: 0, materialIndex: 5, shape: 'box', min: [39.1, 58.2, 0.0], max: [40.7, 60.0, 1.8] }
  ],
  materialOptions: {
    perMaterial: [
      { metalness: 0.04, roughness: 0.58 },
      { metalness: 0.0, roughness: 0.42 },
      { metalness: 0.02, roughness: 0.82 },
      { metalness: 0.0, roughness: 0.48 },
      { metalness: 0.62, roughness: 0.3 },
      { metalness: 0.02, roughness: 0.62 },
      { metalness: 0.0, roughness: 0.55 }
    ]
  },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1
}, {
  id: 'sensor_rotary_speed_encoder',
  name: 'Rotary Speed Encoder',
  category: 'Otros',
  description: 'Disco codificador rotatorio con ranuras para lectura de movimiento y velocidad. Modelo STL original con acabado negro.',
  modelPath: './modelos/Otros/Rotary-Speed-Encoder.stl',
  material: 'Plástico',
  colorHex: '#181C24',
  materialColors: ['#181C24'],
  materialOptions: { metalness: 0.08, roughness: 0.62 },
  fallbackPorts: [],
  rawOrientation: true,
  scale: 1
}]);
export const KID_KNEX_PARTS = [];
