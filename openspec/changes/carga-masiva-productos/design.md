# Diseño: carga masiva de productos

## Context

La [propuesta](./proposal.md) agrega dos puntos de entrada a la misma [capacidad de importación](./specs/importacion-catalogos-productos/spec.md). El exportador actual parte de fichas de inventario y genera una hoja por taller. El catálogo general y las asociaciones de proveedor ya guardan los importes por separado. Compras usa el costo de referencia si es mayor que cero y, en caso contrario, el costo general; su selección habitual sigue dependiendo de la ficha del taller.

## Goals / Non-Goals

- Compartir la lectura de Excel, el mapeo, la validación y la vista previa, con campos y destinos explícitos para cada contexto.
- Evitar escrituras implícitas o duplicadas y tratar la actualización de costo general posterior como una operación independiente.
- No sustituir la exportación de inventario, el flujo de alta contextual de compras ni la edición manual de productos y vínculos. No crear un modelo de importación que también reciba mercadería o cambie operaciones existentes.

## Decisions

### Un modal, dos contextos de negocio

El contexto general o de proveedor se fija al abrir el modal y se valida del lado servidor. Las dos entradas comparten el mapeo, pero mantienen conjuntos de campos distintos. `Precio Compra` se resuelve al costo general o al vínculo, nunca a ambos. El exportador de inventario conserva su contrato; las nuevas descargas parten del catálogo general o de los vínculos y reutilizan el constructor Excel existente. Exportar identificadores como texto permite conservar los ceros iniciales.

### Mapeo por columna, no por posición fija

Leer los encabezados de la fila 1 y representar las columnas por posición para distinguir encabezados repetidos. Ofrecer solo las columnas con encabezado y mantenerlas disponibles para todos los campos de destino, aunque ya estén asignadas. Aplicar coincidencia exacta normalizada antes de alias de encabezado completo. El costo no se confunde con venta; `PN` se reconoce solo como referencia del proveedor. `Descripción` puede sugerir nombre en listas de proveedor sin un encabezado de nombre. No usar `ALIAS`, `Reemplazo` ni `Formato Cumpas` como equivalencias automáticas. Para las hojas del reporte de inventario que comparten encabezados se propone reutilizar el mapeo; con encabezados distintos, permitir seleccionar una hoja.

| Campo | Alias iniciales además del encabezado estándar |
| --- | --- |
| Código interno | `Código interno`, `SKU interno` |
| Código del proveedor | `Código proveedor`, `SKU proveedor`, `Referencia proveedor`, `PN`, `P/N`, `Part Number`, `Nro. de parte` |
| Nombre | `Nombre del producto`, `Artículo`, `Producto`; `Descripción` como alternativa solo para altas desde proveedor |
| Precio Compra | `Costo`, `Costo unitario`, `Costo de Referencia`; desde proveedor también `Precio Unit`, `Precio Unitario`, `Precio de Lista`, `Precio de Lista USD` |
| Precio Venta | `Precio de venta`, `PVP`; no `Precio`, `Precio Unit` ni `Precio de Lista` |
| Categorías | `Categoría` |

### Separar revisión, aplicación y copia posterior

El servidor determina las altas, cambios y conflictos de la vista previa a partir de los identificadores y permisos de la empresa. La vista previa no escribe en el catálogo ni en los vínculos. Al confirmar, el cliente envía en un único request las filas normalizadas de todas las hojas seleccionadas, los datos revisados y la clave de idempotencia. El servidor valida el request y llama a una única RPC de confirmación para ambos contextos.

En una sola transacción, la RPC revalida permisos, alcance de empresa y datos de la vista previa, y ejecuta todas las altas, actualizaciones y escrituras de vínculos. Reutiliza las reglas de normalización y unicidad de productos y vínculos. Usa bloqueos o escrituras condicionadas a los valores revisados para evitar sobrescribir cambios concurrentes. Un conflicto o error de escritura aborta la transacción completa, incluso si ya se habían escrito filas de otras hojas. Las filas que la vista previa marcó con error no se escriben: el cliente no envía su huella de revisión y la RPC las omite del plan de escritura. Si una fila revisada como válida pasa a tener error, o una revisada con error pasa a ser válida, la huella no coincide y se exige una nueva revisión.

La RPC guarda la clave de idempotencia, una huella de los datos confirmados y el resultado en la misma transacción que las escrituras. La clave es única por empresa. Las confirmaciones concurrentes con la misma clave se coordinan mediante esa unicidad. Tras validar el alcance y los permisos del request, un reintento con la misma clave y huella devuelve el resultado guardado. Una huella distinta para la misma clave devuelve un conflicto.

La segunda etapa recibe únicamente el subconjunto de costos informados y efectivamente guardados para ese proveedor en la importación. El servidor verifica que se trate del mismo resultado y que haya permiso para editar productos. Se coteja el costo general mostrado antes de escribir y no se preseleccionan referencias en cero. Esta operación no vuelve a leer el archivo y se ejecuta en su propia transacción. Si falla, se revierten los cambios de la copia y se conserva la importación del proveedor.

### DolarApi como sugerencia, no como requisito de disponibilidad

Consultar `GET https://dolarapi.com/v1/dolares/blue` solo al seleccionar USD para el costo. Consumir `venta` como número positivo y `fechaActualizacion` como dato de referencia. Una cotización manual válida toma precedencia. La conversión usa un único valor confirmado, con la precisión monetaria ya usada por el sistema. Mantener validación y conversión del lado servidor; mostrar los mismos importes en la vista previa que se guardarán al confirmar. No introducir una cotización automática para el precio de venta.

### Categorías y límites del lote

Las celdas de categorías usan los nombres del catálogo separados por `;`. La descarga escapa las barras invertidas y los separadores que formen parte de un nombre ya existente. La carga conserva las categorías anteriores al dejar la celda vacía y valida las categorías agregadas contra los nombres admitidos.

El archivo puede pesar hasta 8 MiB. Cada lote admite hasta 12.000 filas y 4.000.000 bytes de JSON en la API, por debajo del límite predeterminado de [Vercel Functions](https://vercel.com/docs/functions/limitations#request-body-size). La confirmación aplica todas las filas del lote en una sola transacción.

Medición local en PostgreSQL 17.4 y Node 22 con una lista sintética de 10.985 filas y seis columnas, cuatro de ellas mapeadas. El `.xlsx` pesó 431.951 bytes, la lectura y el mapeo tardaron 304 ms, el request de revisión ocupó 1.866.021 bytes y el de confirmación 2.678.850 bytes. La RPC de revisión tardó 602 ms y la de confirmación 1.181 ms, más 12 ms de `COMMIT`. La prueba de límite rechazó 12.001 filas antes de escribir.

## Risks / Trade-offs

- **Código externo sin correspondencia** → exigir código interno cuando no identifica un vínculo único. No garantizar altas automáticas con planillas que solo traen `PN`.
- **Pérdida de precisión o cambios accidentales** → preservar ceros en códigos, diferenciar vacío de cero y revisar explícitamente cambios generales desde un proveedor. No corregir el IVA ni el tamaño de empaque por inferencia.
- **Tiempo o tamaño de carga** → medir la lectura, el tamaño del request y la duración de la transacción con un volumen comparable a la referencia de repuestos (10.985 filas), sin incluir los archivos reales en el repositorio. Si el lote excede los límites acordados, mostrar el motivo antes de aplicar cambios.
- **Documentación duplicada** → el delta de OpenSpec pasa a ser el contrato de implementación; el [borrador funcional](../../../docs/product/carga-masiva-productos.md) queda como antecedente.

## Migration Plan

Incorporar mediante una migración aditiva la RPC de confirmación y el registro de confirmaciones idempotentes, con los mismos límites de empresa y permisos. Conservar las estructuras actuales de catálogo y vínculo. No se requiere backfill de precios ni de referencias. Para revertir, retirar el acceso al importador sin eliminar productos ni deshacer de forma masiva los cambios ya confirmados.
