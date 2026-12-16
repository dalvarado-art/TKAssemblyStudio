# Biblioteca de modelos 3D

Los modelos de componentes se organizan por categoría. Los archivos STL se almacenan en las subcarpetas correspondientes y se referencian desde `js/catalog-data.js`.

## Estructura

- `tornilleria/tornillos/`
- `tornilleria/tuercas/`
- `tornilleria/arandelas/`
- `actuadores/`
- `sensores/`
- `placas/`
- `impresiones-3d/`
- `MDF/`

## Convenciones

- Usar nombres descriptivos y dimensiones en milímetros, por ejemplo `M3x10-phillips.stl`.
- Mantener los modelos en escala real: 1 unidad de Three.js equivale a 1 mm al importarlos.
- Registrar en el catálogo el nombre, categoría, material, dimensiones, color y ruta relativa del archivo.
- No guardar aquí geometrías generadas proceduralmente; estas permanecen definidas en el código hasta que se sustituya por un archivo de modelo.
