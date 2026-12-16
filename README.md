# TK Assembly Studio

Entorno web de Tecnikids para visualizar, organizar y ensamblar componentes 3D a partir de modelos STL.

## Stack
- Vite + JavaScript ES Modules
- Three.js
- STLLoader y OrbitControls
- TK Design System 1.3.0 (snapshot local versionado)

## Desarrollo
```bash
npm install
npm run dev
```

## Producción
```bash
npm run build
npm run preview
```

Los modelos oficiales se incorporan progresivamente en `public/models/<categoria>/` y se registran en `src/data/components.json`. También se pueden importar archivos STL locales durante la sesión.

Categorías iniciales: placas, sensores, actuadores, conectores y electrónica.

## Controles del visor
- Arrastrar: rotar cámara.
- Rueda: zoom.
- Botón derecho + arrastrar: desplazar.
- Vista inicial: restablece la cámara.

## Identidad visual
La aplicación utiliza el snapshot versionado de TK Design System 1.3.0. El tema oscuro institucional emplea fondo `#181C24`, superficies `#232834` / `#2D3542`, bordes `#394152`, texto blanco y Poppins. Colores de marca: azul `#567DF6`, amarillo `#FFE870`, coral `#ED6762`, verde `#13D18D` y grafito `#2F3644`.

## Estado
Versión inicial 0.1.0: shell de aplicación, biblioteca de componentes, visor STL y panel de propiedades. El ensamblaje de múltiples piezas y la persistencia de proyectos quedan para las siguientes fases.