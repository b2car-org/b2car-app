# Tareas: carga masiva de productos

## 1. Contrato Excel

- [ ] 1.1 Cerrar la representación de categorías y medir la lectura, el tamaño del request y la duración de la transacción con un `.xlsx` sintético comparable a 10.985 filas. Registrar los límites acordados y verificar que un lote que los exceda se rechace antes de aplicar cambios.
- [ ] 1.2 Agregar las dos descargas editables con el constructor existente. Verificar encabezados, códigos como texto, productos generales sin stock, aislamiento por proveedor y exportación de inventario sin cambios.
- [ ] 1.3 Implementar lectura de encabezados en fila 1, mapeo manual y sugerencias con alias. Verificar `PN`, `Descripción`, `Precio Unit`, `Precio de Lista USD`, encabezados duplicados y el rechazo de títulos antes del encabezado con archivos sintéticos.

## 2. Preparación y aplicación

- [ ] 2.1 Preparar la vista previa desde el servidor con permisos, normalización de códigos, distinción entre vacío y cero y detección de conflictos entre hojas. Verificar escenarios de alta, vínculo existente, vínculo nuevo, referencia externa ambigua y permisos insuficientes.
- [ ] 2.2 Implementar un único request de confirmación y una única llamada a la nueva RPC para aplicar todas las altas, actualizaciones y vínculos en una transacción. Probar que un fallo de escritura después de crear un producto y actualizar otro revierte todo el lote, y que un cambio concurrente desde la vista previa requiere una nueva revisión.
- [ ] 2.3 Integrar `venta` de DolarApi y conversión del costo a ARS. Verificar ARS sin consulta, USD precargado, cotización manual ante error o respuesta tardía y el mismo importe al previsualizar y al guardar.
- [ ] 2.4 Aplicar la copia posterior al costo general en su propia transacción, solo sobre el resultado confirmado y con permiso de edición de productos. Verificar selección parcial y copia del importe guardado en ARS sin reconversión ni cambios de venta. Simular una falla después de la primera escritura y comprobar que se revierten los cambios de la copia y se conserva la carga del proveedor.
- [ ] 2.5 Guardar la clave de idempotencia y su resultado dentro de la transacción de confirmación. Probar una respuesta perdida después del commit, dos confirmaciones concurrentes con el mismo lote y clave, y el rechazo de un lote distinto con una clave ya aplicada.

## 3. Flujo de usuario e integración

- [ ] 3.1 Agregar las acciones en el listado general y la pestaña Productos de proveedor. Verificar que cada punto de entrada muestra su contexto y la descarga correspondiente.
- [ ] 3.2 Conectar el modal, revisión, confirmación y resultado. Verificar que volver al mapeo preserva el archivo, que la advertencia de `Precio Venta` es visible antes de confirmar y que la copia posterior no aparece si no cambió un costo del proveedor.
- [ ] 3.3 Recorrer ambos flujos de punta a punta con Excels sintéticos: catálogo descargado y reimportado, proveedor con USD y caso de inventario con varias hojas. Verificar que se conservan stock e historial y que una compra nueva sigue dando prioridad al costo de referencia cuando es positivo.
