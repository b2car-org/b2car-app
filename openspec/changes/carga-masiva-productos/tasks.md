# Tareas: carga masiva de productos

## 1. Contrato Excel

- [x] 1.1 Cerrar la representación de categorías y medir la lectura, el tamaño del request y la duración de la transacción con un `.xlsx` sintético comparable a 10.985 filas. Registrar los límites acordados y verificar que un lote que los exceda se rechace antes de aplicar cambios.
- [x] 1.2 Agregar las dos descargas editables con el constructor existente. Verificar encabezados, códigos como texto, productos generales sin stock, aislamiento por proveedor y exportación de inventario sin cambios.
- [x] 1.3 Implementar lectura de encabezados en fila 1, mapeo manual y sugerencias con alias. Verificar `PN`, `Descripción`, `Precio Unit`, `Precio de Lista USD`, encabezados duplicados y el rechazo de títulos antes del encabezado con archivos sintéticos.

## 2. Preparación y aplicación

- [x] 2.1 Preparar la vista previa desde el servidor con permisos, normalización de códigos, distinción entre vacío y cero y detección de conflictos entre hojas. Verificar escenarios de alta, vínculo existente, vínculo nuevo, referencia externa ambigua y permisos insuficientes.
- [x] 2.2 Implementar un único request de confirmación y una única llamada a la nueva RPC para aplicar todas las altas, actualizaciones y vínculos en una transacción. Probar que un fallo de escritura después de crear un producto y actualizar otro revierte todo el lote, y que un cambio concurrente desde la vista previa requiere una nueva revisión.
- [x] 2.3 Integrar `venta` de DolarApi y conversión del costo a ARS. Verificar ARS sin consulta, USD precargado, cotización manual ante error o respuesta tardía y el mismo importe al previsualizar y al guardar.
- [x] 2.4 Aplicar la copia posterior al costo general en su propia transacción, solo sobre el resultado confirmado y con permiso de edición de productos. Verificar selección parcial y copia del importe guardado en ARS sin reconversión ni cambios de venta. Simular una falla después de la primera escritura y comprobar que se revierten los cambios de la copia y se conserva la carga del proveedor.
- [x] 2.5 Guardar la clave de idempotencia y su resultado dentro de la transacción de confirmación. Probar una respuesta perdida después del commit, dos confirmaciones concurrentes con el mismo lote y clave, y el rechazo de un lote distinto con una clave ya aplicada.

## 3. Flujo de usuario e integración

- [x] 3.1 Agregar el ícono para importar junto a la descarga de inventario en Catálogo de Productos y las acciones en la pestaña Productos de proveedor. Verificar el contexto y la descarga de cada punto de entrada.
- [x] 3.2 Conectar el modal, revisión, confirmación y resultado. Verificar que volver al mapeo preserva el archivo, que la advertencia de `Precio Venta` es visible antes de confirmar y que la copia posterior no aparece si no cambió un costo del proveedor.
- [x] 3.3 Recorrer ambos flujos de punta a punta con Excels sintéticos: catálogo descargado y reimportado, proveedor con USD y caso de inventario con varias hojas. Verificar que se conservan stock e historial y que una compra nueva sigue dando prioridad al costo de referencia cuando es positivo.
- [x] 3.4 Permitir confirmar con filas con error, que se omiten y se avisan en la vista previa. Agregar búsqueda, paginado de 10 filas y filtros por tipo de fila a la revisión. Verificar en la RPC que se guardan solo las filas válidas, que una fila que cambia de válida a error (o al revés) exige nueva revisión y que no se confirma un lote sin filas válidas.
