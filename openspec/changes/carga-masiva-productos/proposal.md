# Carga masiva de productos y listas de proveedores

## Why

Los talleres necesitan actualizar precios y catálogos desde Excel sin editar cada producto o proveedor a mano. Una misma planilla debe poder convertirse en cambios revisables sin confundir el costo general, el costo de un proveedor y el precio de venta.

## What Changes

- Agregar un ícono de importación en el Catálogo de Productos, junto a la descarga de inventario. Ofrecer la descarga del catálogo general en el modal.
- Agregar íconos de descarga e importación en la pestaña Productos de cada proveedor, con altas y vínculos cuando corresponda.
- Compartir un modal de importación `.xlsx` con encabezados en la primera fila, sugerencias por expresiones regulares, mapeo manual y vista previa antes de guardar.
- Usar un único campo `Precio Compra`, con destino determinado por el punto de entrada. Permitir costos en ARS o en USD, con conversión en pesos y cotización blue de venta editable.
- Reconocer `Precio Venta` como precio general opcional y ofrecer copiar costos del proveedor al catálogo general solo después de confirmar la primera carga.

Fuera del MVP: renombrar códigos existentes, buscar automáticamente encabezados en filas posteriores, persistir plantillas de mapeo, inferir equivalencias, convertir por caja, ajustar IVA o recalcular el margen. No se registran compras ni movimientos de stock.

## Capabilities

### New Capabilities

- `importacion-catalogos-productos`: exportación e importación del catálogo general y de productos por proveedor, con validación, conversión de costos y confirmaciones separadas.

### Modified Capabilities

## Impact

- Listado y ficha de proveedores, catálogo general de productos y exportación Excel.
- API de importación y persistencia del catálogo y de las asociaciones, con permisos por destino y alcance de empresa.
- DolarApi como fuente de una cotización sugerida, sin dependencia obligatoria para guardar si se ingresa una cotización manual.
- El circuito de compras conserva la precedencia de costo del proveedor sobre el costo general y el alta contextual de la ficha del taller.
