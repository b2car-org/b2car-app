# Spec funcional: carga masiva de productos y listas de proveedores

## Objetivo

Permitir que un taller descargue un listado de B2Car, lo edite en Excel y lo vuelva a importar. También debe poder importar una lista de su proveedor con encabezados distintos a los de B2Car. La carga actualiza el catálogo general o el vínculo con un proveedor según desde dónde se inicia, sin registrar compras ni movimientos de stock.

## Alcance acordado

### Puntos de entrada y descargas

| Desde dónde | Acciones | Alcance de la carga |
| --- | --- | --- |
| Pestaña **Catálogo de Productos** | Ícono de subir **Importar catálogo general**, junto a la descarga de inventario. El modal ofrece **Descargar catálogo general**. | Crea productos nuevos o actualiza los datos generales de los existentes, incluido el costo general y el precio de venta. No crea ni modifica vínculos con proveedores. |
| Pestaña **Productos** de la ficha de un proveedor | Íconos **Descargar listado** e **Importar listado**, juntos en la barra de la pestaña. El modal muestra a qué proveedor se está importando. | Crea o actualiza vínculos de ese proveedor. Puede dar de alta un producto general si no existe. Sobre productos existentes, no cambia datos generales salvo el precio de venta informado y la copia opcional de costos posterior. |

- **Catálogo general:** el `.xlsx` editable contiene una fila por producto, incluso si no tiene ficha de stock. Columnas: `Código`, `Nombre`, `Marca`, `Modelo`, `Descripción`, `Categorías`, `Precio Compra` y `Precio Venta`.
- **Listado del proveedor:** el `.xlsx` contiene sus productos vinculados. Columnas: `Código`, `Nombre`, `Código del Proveedor` y `Precio Compra`. **No incluye `Precio Venta`**. Si se agrega esa columna manualmente, el importador puede reconocerla y actualizar el precio de venta general.
- **Exportación de inventario actual:** se conserva. También se puede cargar en el importador general: sus hojas corresponden a talleres y pueden repetir un mismo producto. `Físico`, `Disponible`, `Reservado` y `Pendiente` no se importan.

### Modal de importación

1. **Cargar archivo.** Se admite `.xlsx`. La **fila 1** de cada hoja a importar contiene los encabezados. No se buscan encabezados en filas posteriores; si el archivo empieza con títulos o notas de vigencia, se deben quitar antes de subirlo.
2. **Asignar columnas.** Cada campo de destino tiene un selector con las columnas del archivo que tienen encabezado y la opción **No importar**. Mostrar letra, encabezado y un valor de ejemplo cuando esté disponible. La letra distingue encabezados repetidos. Se puede asignar la misma columna de origen a varios campos.
3. **Preseleccionar por encabezado.** El modal normaliza tildes, mayúsculas, espacios y separadores para comparar encabezados, no para transformar códigos ni datos. Prioriza el nombre estándar de B2Car y luego busca alias mediante expresiones regulares específicas por campo. Si varias columnas coinciden con la misma prioridad o ninguna coincide claramente, no preselecciona. Toda sugerencia es editable.
4. **Revisar la vista previa.** Mostrar altas, actualizaciones, nuevos vínculos, filas sin cambios y errores con hoja y número de fila. En cambios de precio o costo, mostrar el valor actual y el nuevo, y especificar si se trata del catálogo general o de un proveedor. Se puede volver al mapeo sin recargar el archivo. Hasta confirmar no se escribe ningún cambio. El listado se pagina de a 10 filas y se puede buscar en todas las filas (por código, nombre, código del proveedor, hoja y fila, o texto del error) y filtrar por **Todas las filas**, **Actualizaciones**, **Productos nuevos**, **Vínculos nuevos** (solo en la ficha de un proveedor), **Sin cambios** y **Con errores**.
5. **Confirmar y ver el resultado.** Si hay filas con error, la vista previa avisa que se ignorarán al confirmar y que el resto de la carga se importará igual; si todas las filas tienen error, no hay nada para importar y no se puede confirmar. Guardar los cambios de las filas válidas y confirmar que la carga se guardó, sin repetir el recuento de la vista previa. Si se guardaron cambios de costo para un proveedor, ofrecer la copia opcional al catálogo general como una acción aparte.

#### Alias iniciales para preselección

| Campo de destino | Encabezados y alias iniciales | Precaución |
| --- | --- | --- |
| Código interno | `Código`, `Código interno`, `SKU interno` | `PN`, `P/N` y `Código del Proveedor` no son código interno. |
| Nombre | `Nombre`, `Nombre del producto`, `Artículo`, `Producto` | En una lista de proveedor, `Descripción` también puede sugerir **Nombre** para el alta si no hay un encabezado explícito de nombre. En la carga general, `Descripción` es un campo separado. |
| Código del proveedor | `Código del Proveedor`, `Código proveedor`, `SKU proveedor`, `Referencia proveedor`, `PN`, `P/N`, `Part Number`, `Nro. de parte` | `ALIAS`, `Reemplazo` y `Formato Cumpas` no se preseleccionan como identificadores. |
| Precio Compra | `Precio Compra`, `Costo`, `Costo unitario`, `Costo de Referencia`; en la ficha de proveedor también `Precio Unit`, `Precio Unitario`, `Precio de Lista` y `Precio de Lista USD` | Hay **un solo selector de costo**. Los alias no deciden ni el destino ni la moneda. |
| Precio Venta | `Precio Venta`, `Precio de venta`, `PVP` | No asignar `Precio de Lista`, `Precio Unit` ni `Precio` genérico a este campo. |
| Marca, modelo, descripción y categorías | `Marca`, `Modelo`, `Descripción`, `Categoría` y `Categorías` | Estos campos se editan en la carga general. |

**Listas de referencia:** Repuestos tenía los encabezados en la fila 10 (`PN`, `Descripción`, `Precio de Lista USD`); Filtros Dealer, en la fila 7 (`PN`, `Descripción`, `Precio Unit`). Una vez movidos los encabezados a la primera fila, el modal debe sugerir esos tres campos. Ninguna de las listas trae un código interno de B2Car, y el alias de filtros tiene duplicados. Ambas listas indican USD sin IVA: después de asignar el costo, el usuario debe seleccionar USD para convertirlo. `QTY caja` y `Qty Pack` no cambian el importe unitario.

### Identidad, altas y vínculos

- El **código interno** identifica un producto dentro de la empresa. Si ya existe, se reutiliza. Si no existe y la fila trae código interno y nombre válidos, se crea un producto distinto. El nombre no se usa para identificar productos. Cambiar un código en el archivo **no renombra** el producto original ni mueve sus vínculos, existencias o historial. La vista previa muestra el resultado como un alta.
- En la carga de proveedor, si no se informa código interno, el código del proveedor alcanza solo si identifica **un único vínculo existente** de ese proveedor. Si no hay coincidencia o hay varias, se pide el código interno. Si ambos códigos vienen informados y el código del proveedor ya está vinculado a otro producto, se marca conflicto; nunca se reasigna ese vínculo en silencio.
- Si el producto general existe y no está vinculado al proveedor, se crea el vínculo. Si ya está vinculado, se modifica el vínculo en lugar de duplicarlo. Si no existe, se crea el producto general junto con su vínculo. Si falla el vínculo, el alta de esa fila no debe quedar a medias.
- Para un producto nuevo creado desde un proveedor, se usa el nombre informado y el precio de venta general queda en `$0` si no se informa. El costo general no se toma de la columna de costo del proveedor; se inicializa en `$0` y puede completarse con la acción posterior. Mostrar en el resultado qué altas quedaron con precio de venta cero.
- El código del proveedor y el costo de referencia son propios del vínculo. Se conserva el proveedor predeterminado de los vínculos existentes y la carga no marca vínculos nuevos como predeterminados.
- Una columna sin asignar o una celda vacía no pisa un dato existente. `0` explícito sí cuenta como importe. Los códigos se tratan como identificadores de texto: se conservan los ceros a la izquierda y no se deducen equivalencias entre códigos por similitud.

### Precio Compra y cotización

El mismo campo **Precio Compra** tiene un único destino según el punto de entrada:

- **Catálogo general:** actualiza el costo general del producto. No cambia el costo de ningún proveedor.
- **Ficha de proveedor:** actualiza únicamente el costo de compra del proveedor seleccionado. No cambia el costo general ni el de otros proveedores.

Al asignar una columna a **Precio Compra**, aparece **Moneda del costo (ARS / USD)**, con **ARS** por defecto. En ARS se guarda el importe tal como se lee, sin consultar una cotización. Si no se asigna una columna de costo, no aparece el selector de moneda.

En **USD** aparece el campo editable **Cotización (ARS por USD)**. El modal consulta `GET https://dolarapi.com/v1/dolares/blue` y usa **`venta`** como valor sugerido. Si el servicio devuelve `compra: 1640` y `venta: 1660`, el valor sugerido es `1660`. Una respuesta tardía no debe pisar una cotización que el usuario ya ingresó.

La cotización debe ser un número válido mayor que cero. Si el servicio no responde o el valor no es válido, el usuario puede ingresarla manualmente. No usar una cotización fija de respaldo. Se aplica una sola cotización a toda la columna: **USD 10 × 1.660 = ARS 16.600**. Mostrar en la vista previa el importe de origen, la cotización y el valor final en pesos. Si el usuario cambia la cotización, actualizar la vista previa; al confirmar, usar la cotización revisada sin consultar de nuevo. No convertir `Precio Venta` ni sumar IVA o ajustar por empaque.

### Precio Venta general

Si se mapea `Precio Venta`, se actualiza el **precio general de venta**, desde cualquiera de los dos importadores. En la ficha de proveedor, el selector explica que no es un precio de ese proveedor. La vista previa muestra qué precios de venta generales cambiarán, con valor anterior y nuevo, antes de confirmar. No se recalcula el precio de venta por un cambio de costo ni se mantiene el margen automáticamente.

### Acción posterior: usar estos costos en el catálogo general

Solo después de guardar costos nuevos o modificados para un proveedor, ofrecer **Usar estos costos en el catálogo general**. Mostrar los productos afectados y **Costo general actual → nuevo**, permitir elegir filas y confirmar u omitir. Se copia el importe en ARS que se guardó para ese proveedor: no se consulta otra cotización ni se vuelve a convertir. Esta acción no cambia el precio de venta ni los costos de otros proveedores.

Si no se guardó un cambio de costo del proveedor, no se muestra el segundo modal. Omitirlo o que falle la copia no revierte la importación del proveedor. Si el costo general cambió después de la vista previa, mostrar el valor actualizado antes de sobrescribirlo.

### Límites e impacto en otros flujos

- La importación es incremental: productos o vínculos que faltan en el archivo no se borran ni se desvinculan. La carga no crea fichas de inventario ni cambia cantidades, límites de stock, saldos, compras o ventas históricas.
- El selector habitual de compra sigue dependiendo de la ficha del taller. Un producto importado sin ficha se puede buscar y preparar desde el alta contextual de compra del taller correspondiente. La sugerencia de compra sigue usando el costo de referencia del proveedor cuando es mayor que cero; si no, usa el costo general.
- Aplicar los permisos del dato afectado y el alcance de la empresa también al confirmar: editar productos para altas y cambios generales; editar proveedores para cambios de vínculo. Una acción sin permiso se informa, no se descarta silenciosamente. El modal de copia de costos requiere permiso de edición de productos.
- Repetir un archivo no debe duplicar productos ni vínculos. Si varias hojas del inventario traen el mismo código con los mismos valores generales, procesarlo una vez. Si contradicen un valor a modificar, señalar ambas filas; no elegir por orden de hoja.

## Propuestas para cerrar la primera implementación

- **Confirmación por lote:** validar primero y mostrar errores por hoja y fila. Las filas con error (incluidas las que tienen conflictos sin resolver) se omiten al confirmar y se aplica el resto del lote; la vista previa lo avisa. Volver a validar al confirmar si otro usuario cambió datos relevantes desde la vista previa, incluidas las filas que pasaron a tener error o dejaron de tenerlo. Un fallo de escritura revierte todo el lote. No presentar como aplicada una carga fallida.
- **Montos:** validar números finitos y no negativos; usar la precisión monetaria del sistema para convertir y comparar. Mostrar los ceros explícitos en la revisión. En la copia posterior, no preseleccionar costos de proveedor en cero para evitar pisar un costo general por accidente.
- **Varias hojas:** reaplicar el mismo mapeo a hojas que comparten la fila de encabezados, como en el Excel de inventario. Si no coinciden, pedir elegir una hoja en vez de combinar mapas distintos silenciosamente.
- **Categorías:** acordar la representación en la celda antes de implementar la ida y vuelta. Propuesta: los nombres válidos separados por `;`, sin crear categorías nuevas a partir de texto desconocido.

## Escenarios de aceptación

| Escenario | Resultado esperado |
| --- | --- |
| Editar `Precio Compra` en un Excel general y volver a subirlo | Cambia el costo general del producto; no cambia ninguna referencia de proveedor. Las columnas de cantidades del Excel de inventario quedan fuera. |
| Cambiar el código interno por uno que no existe y completar el nombre | Se informa un alta. Se crea un producto nuevo y el anterior queda intacto. |
| Importar un `PN` reconocido en un solo vínculo del proveedor | Se actualiza ese vínculo sin requerir nombre. Con `PN` sin coincidencia, no se crea un producto sin código interno. |
| Importar un código existente que no está vinculado y otro inexistente con nombre | Se vincula el primero y se crea y vincula el segundo. Si no trae precio de venta, el producto nuevo queda con `$0`. |
| Agregar `Precio Venta` a una planilla de proveedor | La vista previa avisa que cambia el precio general y muestra anterior y nuevo. La descarga normal del proveedor no contiene esa columna. |
| Mapear `Precio Unit` y elegir USD con `venta: 1660` | Se precarga `1660`, editable. Un costo de `10` se muestra y guarda como `16.600` ARS si no se modifica la cotización. |
| DolarApi falla, o devuelve un valor tarde tras una edición manual | Se puede continuar con cotización manual válida; el servicio no pisa ese valor. |
| Actualizar el costo del proveedor y omitir la copia | Queda actualizado solo el costo del proveedor. Si se confirma la copia, cambia solo el costo general de los productos seleccionados. |
| Importar un archivo repetido o con una celda de costo vacía | No se crean duplicados y el vacío no modifica el costo. Si la celda contiene `0`, aparece como cambio explícito cuando el costo anterior era distinto. |
| Subir una lista original con títulos antes de los encabezados | El modal no baja a buscar otra fila: indica que los encabezados deben estar en la primera. |
| Importar un archivo donde algunas filas tienen error | La vista previa indica cuántas filas se ignorarán. Al confirmar se guardan las filas válidas y las filas con error no cambian nada. Si todas tienen error, no se puede confirmar. |

## Fuera del MVP y temas pendientes

- **Mejora futura:** corregir o renombrar un código conservando la identidad del producto y su historial. También se difieren la búsqueda automática de encabezados en filas posteriores y las plantillas de mapeo guardadas por proveedor.
- **Sin automatización fiscal o comercial:** no calcular IVA, descuentos, equivalencias de caja o márgenes; no tomar `Reemplazo` como equivalencia entre productos.
- **Por definir antes de implementar:** límite de tamaño y de filas por archivo y formato de categorías. La base de IVA no se transforma en la importación: el importe debe venir con el criterio que el taller usa para cargar costos.

## Referencias del producto actual

- [Exportación de inventario por taller](../../src/app/api/productos/export/productosExportService.ts).
- [Modal que vincula un producto con un proveedor](../../src/app/components/proveedores/ProveedorProductoModal.tsx).
- [Selección de productos y sugerencia de costos en compras](../../src/app/components/operaciones/OperacionFormContext.tsx) y [alta contextual para el taller](../../src/app/components/operaciones/ProductoCompraPanel.tsx).
- [Esquema de productos generales](../../supabase/database/schemas/public/tables/productos.sql) y [vínculos con proveedores](../../supabase/database/schemas/public/tables/productos_proveedores.sql).
