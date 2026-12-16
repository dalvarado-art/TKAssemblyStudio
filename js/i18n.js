const LANGUAGE_KEY = 'knex-studio-language';
const translations = {
  'TK K\'nex 3D Studio — Simulador CAD & Ensamblaje': 'TK K\'nex 3D Studio — 3D CAD & Assembly Simulator',
  'Verde': 'Green',
  'Azul': 'Blue',
  'Rojo': 'Red',
  'Amarillo': 'Yellow',
  'Blanco': 'White',
  'Gris': 'Gray',
  'Morado': 'Purple',
  'Naranja': 'Orange',
  'Negro': 'Black',
  'Verde Lima': 'Lime Green',
  'Celeste': 'Light Blue',
  'Beige': 'Beige',
  'Dorado': 'Gold',
  'Simulador CAD 3D': '3D CAD Simulator',
  'Tema': 'Theme',
  'Vista': 'View',
  'Informes': 'Reports',
  'Archivo': 'File',
  'Exportar y compartir': 'Export & share',
  'Edición': 'Editing',
  'Transformar': 'Transform',
  'Conectar': 'Connect',
  'Exportar': 'Export',
  'Conectar y organizar': 'Connect & organize',
  'Modo presentación': 'Presentation mode',
  'Mostrar ocultas': 'Show hidden',
  'CONSTRUCCIÓN MECÁNICA 3D ·': 'MECHANICAL 3D CONSTRUCTION ·',
  'PIEZAS': 'PARTS',
  'Escanear QR': 'Scan QR',
  'Escanear código QR': 'Scan QR code',
  'Modo Invitado · Iniciar sesión': 'Guest Mode · Sign in',
  'Modo Invitado': 'Guest Mode',
  'Iniciar sesión': 'Sign in',
  'Cerrar sesión': 'Sign out',
  'Sincronizar': 'Sync',
  'Filtros': 'Filters',
  'Modelo Nuevo': 'New Model',
  'Inicia un plano de trabajo en blanco con autoguardado.': 'Start a blank workspace with autosave.',
  'Cargar Modelo (.JSON)': 'Load Model (.JSON)',
  'Importa un armado guardado previamente desde tu equipo.': 'Import a previously saved model from your device.',
  'Modelos Previos en este Navegador': 'Previous Models in This Browser',
  'Tus avances se guardan automáticamente mientras trabajas.': 'Your progress is saved automatically while you work.',
  '0 guardados': '0 saved',
  'Buscar modelo...': 'Search model...',
  'TK K\'nex 3D Studio • Almacenamiento local automático': 'TK K\'nex 3D Studio • Automatic local storage',
  'Renombrar Armado K\'nex': 'Rename K\'nex Model',
  'Nuevo nombre del proyecto': 'New project name',
  'Cancelar': 'Cancel',
  'Guardar Nombre': 'Save Name',
  'Cerrar': 'Close',
  'Lista de Materiales (BOM) —': 'Bill of Materials (BOM) —',
  'Pieza': 'Part',
  'Categoría': 'Category',
  'Color': 'Color',
  'Cant.': 'Qty.',
  'Total de piezas:': 'Total parts:',
  'Copiar Lista': 'Copy List',
  'Manual de Armado Paso a Paso —': 'Step-by-Step Assembly Manual —',
  'Modelo K\'nex': 'K\'nex Model',
  'Auto-Generar Pasos': 'Auto-Generate Steps',
  'Guardar / Imprimir PDF': 'Save / Print PDF',
  'Estructura de Pasos': 'Step Structure',
  '+ Nuevo Paso': '+ New Step',
  'Salir de Presentación (ESC)': 'Exit Presentation (ESC)',
  'Inicio': 'Home',
  'Guardar y volver a Pantalla de Inicio': 'Save and return to Home',
  'Armado K\'nex #1': 'K\'nex Model #1',
  'Armado K\'nex': 'K\'nex Model',
  'Haz clic para renombrar este armado': 'Click to rename this model',
  'Guardado': 'Saved',
  '+ Nota': '+ Note',
  'Capas': 'Layers',
  'Capas y Grupos': 'Layers and Groups',
  '+ Capa': '+ Layer',
  'Entorno 3D': '3D Environment',
  'Rejilla de trabajo': 'Work Grid',
  'Sombras en plano': 'Plane Shadows',
  'Bordes de piezas': 'Part Edges',
  'Revisar': 'Check',
  'Revisar conexiones e interferencias del modelo': 'Check model connections and interferences',
  'BOM': 'BOM',
  'Manual PDF': 'PDF Manual',
  'Modo Presentación (Pantalla limpia)': 'Presentation Mode (Clean Screen)',
  'Alternar Tema Claro / Oscuro': 'Toggle Light / Dark Theme',
  'Instalar TK K\'nex Studio': 'Install TK K\'nex Studio',
  'Instalar aplicación': 'Install App',
  'Limpiar': 'Clear',
  'Vaciar plano de trabajo': 'Clear workspace',
  'Guardar': 'Save',
  'Guardar armado en archivo .JSON': 'Save model to .JSON file',
  'Abrir': 'Open',
  'Abrir armado desde archivo .JSON': 'Open model from .JSON file',
  'Exportar PNG': 'Export PNG',
  'Descargar captura PNG del armado 3D': 'Download PNG capture of the 3D model',
  'Arrastre Libre': 'Free Drag',
  'Orbitar': 'Orbit',
  'Gizmo Mover': 'Move Gizmo',
  'Rotar': 'Rotate',
  'A Ras del Plano': 'Flush to Plane',
  'A Ras del Plano (G)': 'Flush to Plane (G)',
  'Alinear caras': 'Align Faces',
  'Unir': 'Join',
  'Agrupar': 'Group',
  'Desagrupar': 'Ungroup',
  'Imán: ON': 'Snap: ON',
  'Paso:': 'Step:',
  'Libre (Fluido)': 'Free (Smooth)',
  'Libre': 'Free',
  'Todas las categorías': 'All Categories',
  'Ejes': 'Rods',
  'Conectores': 'Connectors',
  'Ruedas / Engranajes': 'Wheels / Gears',
  'Otros': 'Others',
  'Sub-ensamble aislado': 'Subassembly Isolated',
  'Mostrar Todo': 'Show All',
  'Paso Manual:': 'Manual Step:',
  'Selecciona dos piezas con agujeros o boquillas compatibles.': 'Select two parts with compatible holes or sockets.',
  'Elige primero un puerto de la pieza que se moverá y luego uno de la pieza que se quedará en su posición.': 'First choose a port on the part that will move, then one on the part that will stay in place.',
  'Vista inicial': 'Initial View',
  'Vista inicial isométrica (0)': 'Initial Isometric View (0)',
  'Vista Isométrica 3D': '3D Isometric View',
  'Ver en AR': 'View in AR',
  'Pieza K\'nex': 'K\'nex Part',
  'Cambiar longitud / variante:': 'Change length / variant:',
  'Ángulo de la bisagra': 'Hinge Angle',
  'Enderezar bisagra (0°)': 'Straighten hinge (0°)',
  'Forma del eje flexible': 'Flexible Rod Shape',
  'Editar curvatura': 'Edit Curvature',
  'Restablecer forma original': 'Restore Original Shape',
  'Rotar arrastrando los aros:': 'Rotate by dragging the rings:',
  'Activa los aros de rotación': 'Enable rotation rings',
  'Aro X': 'X Ring',
  'Aro Y': 'Y Ring',
  'Aro Z': 'Z Ring',
  'Desplazar por el eje': 'Move Along Axis',
  'Extremo del eje': 'Rod End',
  'Rotar sobre el eje': 'Rotate Around Axis',
  'Arrastra el aro del modelo: interior 22.5° · exterior 1°.' : 'Drag the model ring: inner 22.5° · outer 1°.',
  'Usar aros de rotación': 'Use Rotation Rings',
  'Color de pieza:': 'Part Color:',
  'Copiar': 'Copy',
  'Cortar': 'Cut',
  'Pegar': 'Paste',
  'Duplicar': 'Duplicate',
  'Espejo X': 'Mirror X',
  'Espejo Z': 'Mirror Z',
  'Ocultar': 'Hide',
  'Rotación con aros (Y)': 'Ring Rotation (Y)',
  'Rotación con aros': 'Ring Rotation',
  'Aislar sub-ensamble': 'Isolate Subassembly',
  'Ver Ficha de Pieza': 'View Part Details',
  'Eliminar': 'Delete',
  'Supr': 'Del',
  'Ficha Técnica de Pieza K\'nex': 'K\'nex Part Specifications',
  'Cerrar': 'Close',
  'Pieza': 'Part',
  'Agrupar Conectadas (Ctrl+G)': 'Group Connected (Ctrl+G)',
  'Color instancia:': 'Instance Color:',
  '0 puertos': '0 ports',
  'Haz clic sobre la superficie de': 'Click on the surface of',
  'la pieza': 'the part',
  'donde encaja un eje o conector.': 'where a rod or connector fits.',
  'Ranura': 'Slot',
  'Agujero': 'Hole',
  'Clip': 'Clip',
  'Borrar Puntos': 'Delete Points',
  'Guardar y Salir': 'Save and Exit',
  'Piezas:': 'Parts:',
  'Clic+Arrastrar fondo: Selección · Clic Der.+Arrastrar: Orbitar · Rueda/Espacio: Mover · Doble Clic: Editar · Clic Der.: Opciones': 'Click+Drag Background: Select · Right-Click+Drag: Orbit · Wheel/Space: Move · Double-Click: Edit · Right-Click: Options',
  'Listo': 'Ready',
  'Arrastra tu archivo': 'Drag your file',
  'aquí o haz clic': 'here or click',
  'Se guardará permanentemente en IndexedDB con su geometría exacta': 'It will be saved permanently in IndexedDB with its exact geometry',
  'Nombre de la pieza': 'Part Name',
  'Color Plástico K\'NEX': 'K\'NEX Plastic Color',
  'Rojo (#ED1C24)': 'Red (#ED1C24)',
  'Escala del archivo STL (mm)': 'STL File Scale (mm)',
  '1.0x — Escala Real en Milímetros (Estándar OpenSCAD)': '1.0x — Real Scale in Millimeters (OpenSCAD Standard)',
  '10.0x — Archivo exportado en Centímetros': '10.0x — File exported in centimeters',
  '25.4x — Archivo exportado en Pulgadas': '25.4x — File exported in inches',
  'Ver armado en realidad aumentada': 'View Model in Augmented Reality',
  'En AR, mueve el teléfono despacio sobre una mesa bien iluminada y con textura; cuando aparezca el indicador, toca la mesa para colocar el armado.': 'In AR, move the phone slowly over a well-lit textured table; when the indicator appears, tap the table to place the model.',
  'Pantalla completa': 'Full Screen',
  'Descargar .glb': 'Download .glb',
  'Descargar marcador ArUco PDF': 'Download ArUco Marker PDF',
  'Abrir cámara': 'Open Camera',
  'Cámara superpuesta': 'Overlay Camera',
  'Cambiar ancho del catalogo': 'Change Catalog Width',
  'Vista superpuesta: mueve el teléfono para girar el armado; usa los gestos para ajustar la vista.': 'Overlay view: move the phone to rotate the model; use gestures to adjust the view.',
  'Tomar foto': 'Take Photo',
  'Recentrar movimiento': 'Recenter Motion',
  'Recentrar modelo': 'Recenter Model',
  'Agregar Pieza STL al Catálogo': 'Add STL Part to Catalog',
  'Subir STL': 'Upload STL',
  'Guardar en Catálogo': 'Save to Catalog',
  'Exportar JSON': 'Export JSON',
  'Importar JSON': 'Import JSON',
  'Revisión del modelo': 'Model Check',
  'Modo unión': 'Join Mode',
  'Restablecer orientación': 'Reset Orientation',
  'Restablecer forma original': 'Restore Original Shape',
  'Editar curvatura': 'Edit Curvature',
  'Editor de Puertos K\'NEX': 'K\'NEX Port Editor',
  'Limpiar': 'Clear',
  'Revisar': 'Check',
  'Listo': 'Ready',
  'Manual PDF': 'PDF Manual',
  'BOM': 'BOM',
  '3D Studio': '3D Studio',
  'TK K\'nex': 'TK K\'nex',
  'K\'nex': 'K\'nex',
  'Studio': 'Studio',
  'Tecnikids': 'Tecnikids',
  'TK': 'TK',
  'Catálogo': 'Catalog',
  'Filtrar piezas por categoría': 'Filter parts by category',
  'Buscar pieza (ej. Eje, Conector)...': 'Search part (e.g. Rod, Connector)...',
  'Todas las categorías': 'All Categories',
  'Ejes': 'Rods',
  'Conectores': 'Connectors',
  'Ruedas / Engranajes': 'Wheels / Gears',
  'Otros': 'Others',
  'Color personalizado': 'Custom Color',
  'Ej. Conector Rojo 3 Vías': 'E.g. Red 3-Way Connector',
  'Mostrar u ocultar Catálogo de Piezas (Atajo: C)': 'Show or hide Parts Catalog (Shortcut: C)',
  'Ocultar catálogo': 'Hide Catalog',
  'Acercar': 'Zoom In',
  'Acercar (+)': 'Zoom In (+)',
  'Alejar': 'Zoom Out',
  'Alejar (-)': 'Zoom Out (-)',
  'Encuadrar vista': 'Fit View',
  'Encuadrar la selección o el modelo (F)': 'Fit selection or model (F)',
  'Alternar cámara Ortográfica / Perspectiva': 'Toggle Orthographic / Perspective Camera',
  'Rotar pieza (Atajo: R o E)': 'Rotate Part (Shortcut: R or E)',
  'Gizmo Mover XYZ (Atajo: W)': 'Move Gizmo XYZ (Shortcut: W)',
  'Arrastre Libre Directo en el Plano (Atajo: V)': 'Direct Free Drag in Plane (Shortcut: V)',
  'Orbitar Cámara 360° con Clic Izquierdo (Atajo: O)': 'Orbit Camera 360° with Left Click (Shortcut: O)',
  'Deshacer (Ctrl+Z)': 'Undo (Ctrl+Z)',
  'Rehacer (Ctrl+Y)': 'Redo (Ctrl+Y)',
  'Duplicar selección (Atajo: D)': 'Duplicate Selection (Shortcut: D)',
  'Eliminar pieza o grupo de escena (Supr)': 'Delete part or group from scene (Del)',
  'Agrupar piezas conectadas o seleccionadas con Shift+Clic (Ctrl+G)': 'Group connected or Shift-click selected parts (Ctrl+G)',
  'Desagrupar conjunto seleccionado (Ctrl+Shift+G)': 'Ungroup selected set (Ctrl+Shift+G)',
  'Selecciona dos piezas para alinear sus caras': 'Select two parts to align their faces',
  'Apoyar la pieza o grupo seleccionado exactamente a ras del plano de trabajo activo (Atajo: G)': 'Place the selected part or group flush with the active work plane (Shortcut: G)',
  'Modo unión (U): la primera pieza seleccionada se mueve; la segunda se queda en su posición. Elige un puerto de cada una.': 'Join mode (U): the first selected part moves; the second stays in place. Choose a port on each.',
  'Cancelar modo unión': 'Cancel Join Mode',
  'Detectar automáticamente sub-ensamble base, columnas y ejes/ruedas': 'Automatically detect base subassembly, columns and rods/wheels',
  'Reflejar respecto al plano X=0': 'Mirror across X=0 plane',
  'Reflejar respecto al plano Z=0': 'Mirror across Z=0 plane',
  'Mostrar piezas ocultas': 'Show Hidden Parts',
  'Mostrar todas las piezas ocultas': 'Show All Hidden Parts',
  'Ver lista de materiales (BOM)': 'View bill of materials (BOM)',
  'Generar Manual de Armado Paso a Paso estilo K\'nex y exportar a PDF': 'Generate K\'nex step-by-step assembly manual and export to PDF',
  'Agregar nota o instrucción de armado en el plano': 'Add assembly note or instruction to the workspace',
  'Guardar y volver a Pantalla de Inicio': 'Save and return to Home',
  'Arrastra para cambiar el ancho del catalogo': 'Drag to resize the catalog',
  'Ver armado en pantalla completa': 'View model in full screen',
  'Ver solo el armado en pantalla completa': 'View only the model in full screen',
  'Salir de pantalla completa': 'Exit Full Screen',
  'Vista Superior Adyacente': 'Adjacent Top View',
  'Vista Inferior Adyacente': 'Adjacent Bottom View',
  'Vista Izquierda Adyacente': 'Adjacent Left View',
  'Vista Derecha Adyacente': 'Adjacent Right View',
  'Arrastra sobre el cubo para orbitar 360° o haz clic en una cara': 'Drag the cube to orbit 360° or click a face',
  'Paso Anterior (←)': 'Previous Step (←)',
  'Siguiente Paso (→)': 'Next Step (→)',
  'Salir del Manual de Pasos': 'Exit Step Manual',
  'Cerrar revisión': 'Close Check',
  'Importar respaldo JSON': 'Import JSON Backup',
  'Exportar piezas subidas a JSON': 'Export uploaded parts to JSON',
  'Acople magnético entre puertos K\'NEX (Mantén ALT al arrastrar para desactivar temporalmente)': 'Magnetic coupling between K\'NEX ports (Hold ALT while dragging to temporarily disable)',
  'Desplazar conector a lo largo del eje': 'Move connector along the rod',
  'Arrastra el control central para ajustar la curvatura; los extremos permanecen fijos.': 'Drag the center control to adjust curvature; the ends stay fixed.',
  'Endereza el eje flexible sin cambiar la posición de la pieza.': 'Straighten the flexible rod without changing the part position.',
  'Ver armado en realidad aumentada': 'View Model in Augmented Reality',
  'Abrir cámara': 'Open Camera',
  'Abrir cámara y colocar': 'Open Camera and Place',
  'Cámara en Vivo (Sin ARCore)': 'Live Camera (Without ARCore)',
  'Cámara superpuesta': 'Overlay Camera',
  'Movimiento activado: inclina o gira el teléfono para interactuar con el armado.': 'Motion enabled: tilt or rotate the phone to interact with the model.',
  'Movimiento listo: inclina o gira el teléfono para interactuar con el armado.': 'Motion ready: tilt or rotate the phone to interact with the model.',
  'Movimiento no disponible en este navegador. Usa los gestos táctiles para interactuar.': 'Motion is unavailable in this browser. Use touch gestures to interact.',
  'Busca el marcador ArUco sobre la mesa.': 'Look for the ArUco marker on the table.',
  'Inclina el teléfono en diagonal y busca el marcador ArUco sobre la mesa.': 'Tilt the phone diagonally and look for the ArUco marker on the table.',
  'Marcador detectado. Modelo fijado sobre el plano de trabajo.': 'Marker detected. Model fixed on the work plane.',
  'Marcador perdido. Conservando la última posición.': 'Marker lost. Keeping the last position.',
  'No se pudo cargar el detector ArUco. Se usará el modo de movimiento.': 'The ArUco detector could not be loaded. Motion mode will be used.',
  'AR nativo no disponible. Abriendo cámara en vivo…': 'Native AR unavailable. Opening live camera…',
  'No se pudo abrir AR nativo. Abriendo cámara en vivo…': 'Native AR could not open. Opening live camera…',
  'No se pudo abrir AR. Revisa los permisos de cámara e inténtalo de nuevo desde un dispositivo compatible.': 'AR could not open. Check camera permissions and try again from a compatible device.',
  'Este navegador o dispositivo no admite AR. Prueba desde un teléfono compatible y abre el sitio con HTTPS.': 'This browser or device does not support AR. Use a compatible phone and open the site with HTTPS.',
  'No se pudo iniciar la cámara AR:': 'AR camera could not start:',
  'Permite el acceso a la cámara para usar Cámara en Vivo.': 'Allow camera access to use Live Camera.',
  'No se pudo iniciar la cámara. Comprueba los permisos y que otra aplicación no la esté usando.': 'The camera could not start. Check permissions and make sure another app is not using it.',
  'Agrega al menos una pieza visible para abrir la cámara superpuesta.': 'Add at least one visible part to open the overlay camera.',
  'La cámara requiere HTTPS y permiso del navegador. Abre TK K’nex Studio desde una conexión segura.': 'The camera requires HTTPS and browser permission. Open TK K’nex Studio from a secure connection.',
  'No se pudo preparar el modelo para realidad aumentada.': 'The model could not be prepared for augmented reality.',
  'Modelo listo. En AR, mueve el teléfono despacio sobre una mesa bien iluminada y con textura; toca cuando aparezca el indicador.': 'Model ready. In AR, move the phone slowly over a well-lit textured table; tap when the indicator appears.',
  'El modelo cargó. Para abrir AR necesitas un teléfono compatible, un navegador compatible y una conexión HTTPS.': 'The model loaded. To open AR you need a compatible phone, browser and HTTPS connection.',
  'No se pudo cargar el modelo para AR. Cierra esta ventana e inténtalo de nuevo.': 'The model could not be loaded for AR. Close this window and try again.',
  'El dispositivo no pudo iniciar AR. Revisa permisos de cámara y compatibilidad del navegador.': 'The device could not start AR. Check camera permissions and browser compatibility.',
  'Buscando una superficie horizontal. Mueve el teléfono despacio sobre la mesa; tócala cuando aparezca el indicador.': 'Looking for a horizontal surface. Move the phone slowly over the table; tap it when the indicator appears.',
  'Armado colocado. Puedes moverte alrededor para verlo desde distintos ángulos.': 'Model placed. Move around it to view it from different angles.',
  'No se detecta bien el entorno. Ilumina la mesa y mueve el teléfono lentamente para ayudar al seguimiento.': 'The environment is not detected well. Light the table and move the phone slowly to help tracking.',
  'La cámara todavía no está lista para tomar la foto.': 'The camera is not ready to take a photo yet.',
  'No se pudo generar la captura.': 'The capture could not be generated.',
  'No se pudo crear el modelo. Inténtalo de nuevo.': 'The model could not be created. Try again.',
  'El visor 3D se pausó. Esperando a que el navegador lo recupere…': 'The 3D viewer paused. Waiting for the browser to recover…',
  'El visor 3D se recuperó.': 'The 3D viewer recovered.',
  'La capa de esta pieza está bloqueada': 'This part\'s layer is locked',
  'Selecciona una pieza o grupo primero': 'Select a part or group first',
  'Alineado exactamente a ras del plano Y=0': 'Aligned exactly flush with Y=0 plane',
  'La pieza ya tiene su orientación inicial.': 'The part already has its initial orientation.',
  'Orientación restablecida; la posición se mantuvo.': 'Orientation restored; position kept.',
  'Selecciona 2 o más piezas (Shift+Clic o arrastre) para agrupar': 'Select 2 or more parts (Shift+Click or drag) to group',
  'Sub-ensamble desagrupado': 'Subassembly ungrouped',
  'Selecciona una pieza o sub-ensamble para reflejar.': 'Select a part or subassembly to mirror.',
  'Selecciona una pieza para ver su ficha técnica': 'Select a part to view its specifications',
  'Alineación de caras cancelada.': 'Face alignment cancelled.',
  'Selecciona exactamente dos piezas con Shift+Clic.': 'Select exactly two parts with Shift+Click.',
  'Primero elige la cara de la última pieza seleccionada.': 'First choose a face on the last selected part.',
  'Haz clic sobre una cara de una pieza.': 'Click a face on a part.',
  'Primero elige una cara de la última pieza seleccionada.': 'First choose a face on the last selected part.',
  'Ahora elige la cara objetivo de la otra pieza.': 'Now choose the target face on the other part.',
  'El segundo clic debe ser sobre la otra pieza seleccionada.': 'The second click must be on the other selected part.',
  'Las caras quedaron alineadas.': 'The faces were aligned.',
  'Vista completa restaurada': 'Full view restored',
  'Selecciona una pieza o sub-ensamble para aislar': 'Select a part or subassembly to isolate',
  'Sub-ensamble aislado': 'Subassembly isolated',
  'Todas las piezas ocultas son visibles nuevamente': 'All hidden parts are visible again',
  'Deshacer': 'Undo',
  'Rehacer': 'Redo',
  'Plano de trabajo vaciado': 'Workspace cleared',
  'No se pudo guardar o compartir el modelo.': 'The model could not be saved or shared.',
  'No se pudo crear la imagen del armado.': 'The model image could not be created.',
  'No se pudo guardar o compartir la imagen.': 'The image could not be saved or shared.',
  'Lista de materiales copiada.': 'Bill of materials copied.',
  'No se pudo copiar la lista de materiales.': 'The bill of materials could not be copied.',
  'No se pudo abrir el modelo. El modelo puede estar dañado.': 'The model could not be opened. It may be damaged.',
  'Modelo eliminado': 'Model deleted',
  'Guardar': 'Save',
  'Guardando…': 'Saving…',
  'Autoguardado': 'Autosave',
  'No se pudo crear el modelo. Inténtalo de nuevo.': 'The model could not be created. Try again.',
  'Error al cargar el modelo': 'Error loading model',
  'Sin título': 'Untitled',
  'Eliminar modelo': 'Delete model',
  'Abrir modelo': 'Open model',
  'Cargar': 'Load',
  'Abrir': 'Open',
  'Modelo guardado': 'Model saved',
  'Abriendo…': 'Opening…',
  'Esperando…': 'Waiting…',
  'Cargando…': 'Loading…',
  'Seleccionado': 'Selected',
  'Sin modelos guardados': 'No saved models',
  'Crear modelo': 'Create model',
  'Modelo Nuevo': 'New Model',
  'Guardar': 'Save',
  'Cancelar': 'Cancel',
  'Cerrar': 'Close',
  'Buscar': 'Search',
  'Configuración': 'Settings',
  'Idioma': 'Language',
  'Cambiar a inglés': 'Switch to English',
  'Cambiar a español': 'Switch to Spanish',
  'Tutorial': 'Tutorial',
  'Abrir tutorial': 'Open Tutorial',
  'Guía rápida de uso': 'Quick Start Guide',
  'Aprende las funciones principales, los controles y los atajos del estudio 3D.': 'Learn the main functions, controls and shortcuts of the 3D studio.',
  'Cerrar tutorial': 'Close Tutorial',
  'Secciones del tutorial': 'Tutorial Sections',
  'Inicio': 'Home',
  'Área de trabajo': 'Workspace',
  'Herramientas': 'Tools',
  'Atajos': 'Shortcuts',
  'Guardado': 'Saving',
  'AR y cámara': 'AR and Camera',
  '1. Inicio': '1. Home',
  'Modelo nuevo': 'New Model',
  'Crea un plano vacío. El proyecto se guarda automáticamente en este navegador.': 'Create an empty workspace. The project is saved automatically in this browser.',
  'Cargar modelo': 'Load Model',
  'Importa un archivo .JSON previamente exportado desde el botón Abrir.': 'Import a .JSON file previously exported with the Open button.',
  'Modelos anteriores': 'Previous Models',
  'Abre, elimina o busca los modelos guardados en el navegador.': 'Open, delete or search models saved in the browser.',
  '2. Área de trabajo': '2. Workspace',
  'Catálogo': 'Catalog',
  'Busca piezas, filtra por categoría y arrastra una pieza al plano 3D.': 'Search for parts, filter by category and drag a part onto the 3D workspace.',
  'Selección': 'Selection',
  'Haz clic en una pieza. Usa Shift+Clic o arrastre para seleccionar varias.': 'Click a part. Use Shift+Click or drag to select several parts.',
  'Capas': 'Layers',
  'Organiza piezas, cambia la visibilidad y bloquea capas para protegerlas.': 'Organize parts, change visibility and lock layers to protect them.',
  'Vista 3D': '3D View',
  'Usa las vistas frontal, superior, derecha y 3D ISO para orientarte.': 'Use front, top, right and 3D ISO views to orient yourself.',
  '3. Herramientas principales': '3. Main Tools',
  'Arrastre libre': 'Free Drag',
  'Mueve piezas directamente sobre el plano.': 'Move parts directly on the workspace.',
  'Orbitar': 'Orbit',
  'Rota la cámara alrededor del modelo.': 'Rotate the camera around the model.',
  'Mover': 'Move',
  'Usa el gizmo XYZ para cambiar la posición.': 'Use the XYZ gizmo to change position.',
  'Rotar': 'Rotate',
  'Gira una pieza con el gizmo de rotación.': 'Rotate a part with the rotation gizmo.',
  'A ras del plano': 'Flush to Plane',
  'Apoya la selección sobre el plano activo.': 'Place the selection on the active plane.',
  'Alinear caras': 'Align Faces',
  'Selecciona dos piezas y alinea sus caras.': 'Select two parts and align their faces.',
  'Unir': 'Join',
  'Conecta piezas mediante puertos compatibles.': 'Connect parts through compatible ports.',
  'Agrupar': 'Group',
  'Combina piezas seleccionadas en un sub-ensamble.': 'Combine selected parts into a subassembly.',
  '4. Atajos de teclado': '4. Keyboard Shortcuts',
  'Deshacer': 'Undo',
  'Rehacer': 'Redo',
  'Copiar, cortar y pegar': 'Copy, cut and paste',
  'Duplicar selección': 'Duplicate Selection',
  'Seleccionar todas las piezas visibles': 'Select All Visible Parts',
  'Agrupar selección': 'Group Selection',
  'Desagrupar': 'Ungroup',
  'Mover, rotar, arrastre libre y orbitar': 'Move, rotate, free drag and orbit',
  'Activar rotación': 'Activate Rotation',
  'A ras del plano': 'Flush to Plane',
  'Encuadrar el modelo': 'Fit the Model',
  'Ocultar / mostrar piezas ocultas': 'Hide / Show Hidden Parts',
  'Activar modo unión': 'Activate Join Mode',
  'Vistas frontal, superior, derecha e ISO': 'Front, top, right and ISO views',
  'Acercar / alejar': 'Zoom In / Out',
  'Orbitar temporalmente mientras se mantiene': 'Temporarily orbit while held',
  'Eliminar selección': 'Delete Selection',
  'Salir del modo activo o cancelar selección': 'Exit the active mode or cancel selection',
  'Pasos anteriores / siguientes del manual': 'Previous / next manual steps',
  '5. Guardado y respaldo': '5. Saving and Backup',
  'Autoguardado': 'Autosave',
  'Los cambios se guardan automáticamente en IndexedDB del navegador.': 'Changes are saved automatically in the browser IndexedDB.',
  'Guardar .JSON': 'Save .JSON',
  'Descarga una copia del modelo para compartirla o conservarla.': 'Download a model copy to share or keep.',
  'Abrir .JSON': 'Open .JSON',
  'Carga una copia exportada desde otro equipo o navegador.': 'Load a copy exported from another device or browser.',
  'Consejo: usa Guardar .JSON antes de limpiar datos del navegador o cambiar de equipo.': 'Tip: use Save .JSON before clearing browser data or changing devices.',
  '6. AR y cámara': '6. AR and Camera',
  'Ver en AR': 'View in AR',
  'Abre la cámara y coloca el armado sobre una superficie cuando el dispositivo lo permita.': 'Open the camera and place the model on a surface when the device allows it.',
  'Cámara en vivo': 'Live Camera',
  'Si AR nativo no está disponible, usa la cámara superpuesta con gestos y movimiento del teléfono.': 'If native AR is unavailable, use the overlay camera with gestures and phone movement.',
  'Manual PDF': 'PDF Manual',
  'Crea pasos de armado, agrega piezas y exporta el manual a PDF.': 'Create assembly steps, add parts and export the manual to PDF.',
  'Cancelar alineación': 'Cancel Alignment',
  'Agrega piezas al plano para revisar el modelo.': 'Add parts to the workspace to check the model.',
  'No hay agujeros o boquillas compatibles entre estas dos piezas.': 'There are no compatible holes or sockets between these two parts.',
  'Todos los puertos compatibles están ocupados. Selecciona otra pieza o puerto.': 'All compatible ports are occupied. Select another part or port.',
  'Haz clic sobre una pieza con agujeros o boquillas.': 'Click a part with holes or sockets.',
  'Estas piezas ya están conectadas. Selecciona primero otra pieza para iniciar una nueva unión.': 'These parts are already connected. Select another part first to start a new join.',
  'Ocultar controles': 'Hide Controls',
  'Restaurar vista completa': 'Restore Full View',
  'No se encontraron piezas con ese filtro.': 'No parts were found with that filter.',
  'Archivo listo:': 'File ready:',
  'Personalizado': 'Custom',
  'Desbloquea la capa de la pieza para unirla.': 'Unlock the part\'s layer to join it.',
  'Desbloquea las capas de ambas piezas para unirlas.': 'Unlock both parts\' layers to join them.',
  'Estas piezas ya pertenecen al mismo conjunto conectado.': 'These parts already belong to the same connected set.',
  'Ese puerto ya está ocupado. Elige otro.': 'That port is already occupied. Choose another.',
  'El conector no tiene un puerto compatible disponible.': 'The connector has no compatible port available.',
  'La conexión a presión requiere un eje y un conector.': 'A press-fit connection requires a rod and connector.',
  'No se pudo alinear esos puertos. Elige otros puntos del conector y del eje.': 'Those ports could not be aligned. Choose other points on the connector and rod.',
  'No se pudo girar el conector manteniendo el acople.': 'The connector could not rotate while keeping the coupling.',
  'Ese puerto ya está ocupado. Elige otro punto.': 'That port is already occupied. Choose another point.',
  'Pieza guardada en catálogo': 'Part saved to catalog',
  'La orientación ya es la inicial; usa "Restablecer forma original" para enderezar el eje.': 'The orientation is already initial; use "Restore Original Shape" to straighten the rod.',
  'Selección': 'Selection',
  'Orbitar': 'Orbit',
  'Mover': 'Move',
  'Editar': 'Edit',
  'Opciones': 'Options',
  'Rueda/Espacio': 'Wheel/Space',
  'Clic Der.+Arrastrar': 'Right-Click+Drag',
  'Clic Der.': 'Right-Click',
  'Doble Clic': 'Double-Click',
  'Clic+Arrastrar fondo': 'Click+Drag Background',
  'No se encontraron conexiones pendientes ni posibles interferencias.': 'No pending connections or possible interferences were found.',
  'Conexiones geométricas detectadas:': 'Detected geometric connections:',
  'Puertos compatibles cercanos sin encajar': 'Nearby compatible ports without fit',
  'No se detectaron puertos compatibles cerca.': 'No compatible ports were detected nearby.',
  'revisar orientación': 'check orientation',
  'Piezas sin conexión cercana': 'Parts without a nearby connection',
  'Todas las piezas tienen al menos una conexión o un puerto cercano.': 'All parts have at least one connection or nearby port.',
  'Posibles interferencias': 'Possible Interferences',
  'No se detectaron solapamientos grandes entre piezas sin conexión.': 'No large overlaps were detected between unconnected parts.',
  'caja superpuesta aprox.': 'approximate overlapping box',
  'Las interferencias se estiman con cajas envolventes; revisa cada caso porque la forma real de las piezas puede dejar espacio libre dentro de esas cajas.': 'Interferences are estimated with bounding boxes; review each case because the actual part shape may leave free space inside those boxes.',
  'Esta pieza no tiene agujeros o boquillas configurados para unir.': 'This part has no holes or sockets configured for joining.',
  'Sin problemas': 'No Issues'
};

const dynamicPatterns = [
  [/^(\d+) guardados$/, '$1 saved'],
  [/^(\d+) guardado$/, '$1 saved'],
  [/^(\d+) puertos$/, '$1 ports'],
  [/^(\d+) puerto$/, '$1 port'],
  [/^(\d+) piezas seleccionadas$/, '$1 parts selected'],
  [/^(\d+) piezas$/, '$1 parts'],
  [/^(\d+) pieza$/, '$1 part'],
  [/^Copiadas (\d+) pieza$/, 'Copied $1 part'],
  [/^Copiadas (\d+) piezas$/, 'Copied $1 parts'],
  [/^Pegadas (\d+) pieza$/, 'Pasted $1 part'],
  [/^Pegadas (\d+) piezas$/, 'Pasted $1 parts'],
  [/^Eliminadas (\d+) pieza$/, 'Deleted $1 part'],
  [/^Eliminadas (\d+) piezas$/, 'Deleted $1 parts'],
  [/^Ocultadas (\d+) pieza$/, 'Hidden $1 part'],
  [/^Ocultadas (\d+) piezas$/, 'Hidden $1 parts'],
  [/^Sub-ensamble agrupado \((\d+) piezas\)$/, 'Subassembly grouped ($1 parts)'],
  [/^Sub-ensamble agrupado \((\d+) pieza\)$/, 'Subassembly grouped ($1 part)'],
  [/^Pieza "(.+)" guardada en catálogo$/, 'Part "$1" saved to catalog'],
  [/^Puerto (.+) añadido$/, 'Port $1 added'],
  [/^Armado K'nex #(\d+)$/, 'K\'nex Model #$1'],
  [/^(\d+) piezas seleccionadas$/, '$1 parts selected'],
  [/^(\d+) piezas ocultas son visibles nuevamente$/, '$1 hidden parts are visible again'],
  [/^Selecciona la segunda pieza\. La primera \((.+)\) se moverá\.$/, 'Select the second part. The first ($1) will move.'],
  [/^Sub-ensamble reflejado en ([XY Z]+) \((\d+) piezas\)\.$/, 'Subassembly mirrored across $1 ($2 parts).'],
  [/^Unión creada en el puerto (.+) de la segunda pieza\.$/, 'Join created on port $1 of the second part.'],
  [/^Archivo listo: (.+)$/, 'File ready: $1'],
  [/^Personalizado \((.+)\)$/, 'Custom ($1)'],
  [/^Se encontraron (\d+) elementos para revisar\.$/, 'Found $1 items to review.'],
  [/^Conexiones geométricas detectadas: (\d+)$/, 'Detected geometric connections: $1'],
  [/^Puertos compatibles cercanos sin encajar \((\d+)\)$/, 'Nearby compatible ports without fit ($1)'],
  [/^Piezas sin conexión cercana \((\d+)\)$/, 'Parts without a nearby connection ($1)'],
  [/^Posibles interferencias \((\d+)\)$/, 'Possible interferences ($1)'],
  [/^(.+) · revisar orientación$/, '$1 · check orientation'],
  [/^(.+) · caja superpuesta aprox\. ([\d.]+) mm³$/, '$1 · approximate overlapping box $2 mm³']
];

const catalogPatterns = [
  [/^Conector (.+)$/, 'Connector $1'],
  [/^Eje (.+)$/, 'Rod $1'],
  [/^Polea (.+)$/, 'Pulley $1'],
  [/^Engrane (.+)$/, 'Gear $1'],
  [/^Caucho (.+)$/, 'Rubber $1'],
  [/^Bisagra (.+)$/, 'Hinge $1'],
  [/^Espaciador (.+)$/, 'Spacer $1'],
  [/^Acople (.+)$/, 'Coupling $1'],
  [/^Acomple (.+)$/, 'Coupling $1'],
  [/^Clip (.+)$/, 'Clip $1']
];

const catalogWords = {
  'Amarilo': 'Yellow',
  'Verde': 'Green',
  'Azul': 'Blue',
  'Rojo': 'Red',
  'Amarillo': 'Yellow',
  'Blanco': 'White',
  'Gris': 'Gray',
  'Morado': 'Purple',
  'Naranja': 'Orange',
  'Negro': 'Black',
  'Verde Lima': 'Lime Green',
  'Celeste': 'Light Blue',
  'Beige': 'Beige',
  'Dorado': 'Gold',
  'gris': 'Gray',
  'Pequeño': 'Small',
  'Pequeña': 'Small',
  'Mediano': 'Medium',
  'Mediana': 'Medium',
  'Grande': 'Large',
  'Flexible': 'Flexible',
  'de Seguridad': 'Safety',
  'Jumbo': 'Jumbo',
  'a 45°': 'at 45°',
  'con Acople': 'with Coupling',
  'con Acomple': 'with Coupling',
  ' con ': ' with ',
  'y': 'and'
};

let currentLanguage = 'es';
let originalDocumentTitle = document.title;
let observer = null;
const originalText = new WeakMap();
const translatedText = new WeakMap();
const originalAttributes = new WeakMap();
const translatedAttributes = new WeakMap();

function translateCatalogText(text) {
  for (const [pattern, replacement] of catalogPatterns) {
    if (!pattern.test(text)) continue;
    let result = text.replace(pattern, replacement);
    for (const [spanish, english] of Object.entries(catalogWords)) {
      result = result.split(spanish).join(english);
    }
    return result;
  }
  return text;
}

export function translateText(text) {
  if (currentLanguage !== 'en' || typeof text !== 'string') return text;
  if (translations[text]) return translations[text];
  for (const [pattern, replacement] of dynamicPatterns) {
    if (pattern.test(text)) return text.replace(pattern, replacement);
  }
  const catalogText = translateCatalogText(text);
  if (catalogText !== text) return catalogText;
  return text;
}

function translateTextNode(node) {
  const current = node.data;
  let original = originalText.get(node);
  let translated = translatedText.get(node);
  if (original === undefined) {
    original = current;
    originalText.set(node, original);
  } else if (current !== original && current !== translated) {
    original = current;
    originalText.set(node, original);
  }
  const leadingWhitespace = original.match(/^\s*/)[0];
  const trailingWhitespace = original.match(/\s*$/)[0];
  const trimmedOriginal = original.trim();
  const translatedValue = currentLanguage === 'en'
    ? translateText(trimmedOriginal)
    : trimmedOriginal;
  const next = trimmedOriginal
    ? `${leadingWhitespace}${translatedValue}${trailingWhitespace}`
    : original;
  translatedText.set(node, next);
  if (current !== next) node.data = next;
}

function translateAttribute(element, attribute) {
  const current = element.getAttribute(attribute);
  if (current === null) return;
  let originals = originalAttributes.get(element);
  let translated = translatedAttributes.get(element);
  if (!originals) {
    originals = {};
    originalAttributes.set(element, originals);
  }
  if (!translated) {
    translated = {};
    translatedAttributes.set(element, translated);
  }
  let original = originals[attribute];
  if (original === undefined) {
    original = current;
    originals[attribute] = original;
  } else if (current !== original && current !== translated[attribute]) {
    original = current;
    originals[attribute] = original;
  }
  const next = currentLanguage === 'en' ? translateText(original) : original;
  translated[attribute] = next;
  if (current !== next) element.setAttribute(attribute, next);
}

function translateElement(element) {
  if (!element || element.nodeType === Node.ELEMENT_NODE &&
    ['SCRIPT', 'STYLE', 'TEXTAREA'].includes(element.tagName)) return;
  if (element.nodeType === Node.TEXT_NODE) {
    translateTextNode(element);
    return;
  }
  if (element.nodeType !== Node.ELEMENT_NODE) return;
  for (const attribute of ['title', 'aria-label', 'placeholder', 'alt']) {
    translateAttribute(element, attribute);
  }
  if (element.id === 'activeModelTitleInput') {
    translateAttribute(element, 'value');
  }
}

function translatePage(root = document.body) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node = walker.currentNode;
  while (node) {
    translateElement(node);
    node = walker.nextNode();
  }
}

function updateLanguageButtons() {
  document.querySelectorAll('[data-language-toggle]').forEach(button => {
    const isEnglish = currentLanguage === 'en';
    button.textContent = isEnglish ? '🌐 ES' : '🌐 EN';
    button.setAttribute('aria-label', isEnglish ? 'Switch to Spanish' : 'Cambiar a inglés');
    button.setAttribute('title', isEnglish ? 'Switch to Spanish' : 'Cambiar a inglés');
  });
}

function setLanguage(language) {
  currentLanguage = language === 'en' ? 'en' : 'es';
  document.documentElement.lang = currentLanguage;
  document.title = currentLanguage === 'en'
    ? translateText(originalDocumentTitle)
    : originalDocumentTitle;
  translatePage();
  updateLanguageButtons();
  try {
    localStorage.setItem(LANGUAGE_KEY, currentLanguage);
  } catch (error) {
    console.warn('No se pudo guardar el idioma seleccionado:', error);
  }
}

function toggleLanguage() {
  setLanguage(currentLanguage === 'en' ? 'es' : 'en');
}

export function initI18n() {
  let savedLanguage = 'es';
  try {
    savedLanguage = localStorage.getItem(LANGUAGE_KEY) || 'es';
  } catch (error) {
    console.warn('No se pudo leer el idioma guardado:', error);
  }
  currentLanguage = savedLanguage === 'en' ? 'en' : 'es';
  originalDocumentTitle = document.title;
  document.querySelectorAll('[data-language-toggle]').forEach(button => {
    button.addEventListener('click', toggleLanguage);
  });
  setLanguage(currentLanguage);
  if (observer) observer.disconnect();
  observer = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') {
        translateElement(mutation.target);
      } else if (mutation.type === 'attributes') {
        translateElement(mutation.target);
      } else {
        mutation.addedNodes.forEach(node => translatePage(node));
      }
    }
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['title', 'aria-label', 'placeholder', 'alt']
  });
}
