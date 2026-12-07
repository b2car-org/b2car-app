# Importación de catálogos de productos

## Purpose

Permitir mantener el catálogo de una empresa y sus listas de proveedores desde Excel, conservando la separación entre costo general, costo del proveedor y precio general de venta.

## ADDED Requirements

### Requirement: Acceso y descarga según el catálogo
El sistema SHALL ofrecer el importador general en Catálogo de Productos y las acciones del proveedor en la pestaña Productos de su ficha. El modal SHALL indicar si la carga corresponde al catálogo general o identificar al proveedor seleccionado.

#### Scenario: Abrir el importador general
- **WHEN** el usuario está en Catálogo de Productos
- **THEN** puede abrir el importador con el ícono de subir junto a la descarga de inventario
- **AND** el modal ofrece la descarga editable del catálogo general

#### Scenario: Gestionar el listado de un proveedor
- **WHEN** el usuario está en la pestaña Productos de la ficha de un proveedor
- **THEN** ve los íconos contiguos para descargar e importar el listado de ese proveedor
- **AND** la descarga se ofrece en la barra de la pestaña

#### Scenario: Descargar el catálogo general editable
- **WHEN** el usuario descarga el catálogo general
- **THEN** obtiene un `.xlsx` con una fila por producto de su empresa, incluso sin inventario, y columnas `Código`, `Nombre`, `Marca`, `Modelo`, `Descripción`, `Categorías`, `Precio Compra` y `Precio Venta`

#### Scenario: Descargar el listado de un proveedor
- **WHEN** el usuario descarga la lista de un proveedor
- **THEN** obtiene un `.xlsx` con sus productos vinculados y columnas `Código`, `Nombre`, `Código del Proveedor` y `Precio Compra`, sin `Precio Venta`

### Requirement: Mapeo editable de columnas
El importador SHALL leer encabezados exclusivamente de la primera fila de cada hoja seleccionada de un `.xlsx`. SHALL mostrar los campos aplicables al contexto con un selector por campo que incluya únicamente las columnas con encabezado y `No importar`. SHALL permitir que una misma columna se asigne a varios campos. SHALL usar coincidencias exactas normalizadas y expresiones regulares por campo para sugerir asignaciones sin impedir la edición manual.

#### Scenario: Encabezados fuera de la primera fila
- **WHEN** la primera fila contiene títulos o notas en lugar de los encabezados requeridos
- **THEN** el sistema indica que los encabezados deben estar en la primera fila y no busca encabezados en filas posteriores

#### Scenario: Preseleccionar una lista externa de proveedor
- **WHEN** la primera fila contiene `PN`, `Descripción` y `Precio Unit` o `Precio de Lista USD` sin otros candidatos de igual prioridad
- **THEN** se sugieren código del proveedor, nombre para el alta y `Precio Compra`, respectivamente
- **AND** no se sugieren código interno ni precio de venta a partir de esos campos

#### Scenario: Corregir o resolver una asignación ambigua
- **WHEN** no hay coincidencia clara o compiten columnas con la misma prioridad
- **THEN** el campo queda sin preseleccionar y el usuario puede elegirlo por letra, encabezado y valor de ejemplo si existe

#### Scenario: Reutilizar una columna con encabezado
- **WHEN** el usuario asigna una columna a un campo y abre el selector de otro campo
- **THEN** la columna asignada sigue disponible y las columnas sin encabezado no aparecen
- **AND** si asigna la misma columna a varios campos, cada campo recibe el valor de esa celda según su propia validación

### Requirement: Vista previa y confirmación
El sistema SHALL validar la carga en una vista previa sin modificar el catálogo ni los vínculos y mostrar altas, cambios, vínculos, filas sin cambios y errores por hoja y fila. SHALL mostrar el valor actual y el nuevo de costos o precios a cambiar. SHALL permitir volver al mapeo sin volver a subir el archivo y requerir confirmación antes de guardar. SHALL paginar las filas de a 10 y permitir buscar en todas ellas y filtrarlas por todas las filas, actualizaciones, productos nuevos, vínculos nuevos (solo para un proveedor), sin cambios y con errores.

#### Scenario: Filas con error en la vista previa
- **WHEN** la vista previa contiene filas con error y otras válidas
- **THEN** el sistema avisa cuántas filas se ignorarán al confirmar y que el resto se importará igual
- **AND** el usuario puede confirmar sin corregirlas, o volver al mapeo o reemplazar el archivo para corregirlas

#### Scenario: Todas las filas tienen error
- **WHEN** ninguna fila de la vista previa es válida
- **THEN** el sistema informa que no hay nada para importar y no permite confirmar

#### Scenario: Revisar y confirmar la carga
- **WHEN** el usuario completa el mapeo
- **THEN** ve los resultados previstos y puede corregir el mapeo antes de que se guarde ningún cambio
- **AND** al confirmar se muestra que el lote se guardó o el error que impidió aplicarlo, con hoja y fila cuando corresponda

#### Scenario: Dato cambiado mientras se revisaba
- **WHEN** un dato relevante cambia entre la vista previa y la confirmación
- **THEN** el sistema informa la diferencia, rechaza el lote completo y pide revisar el dato actualizado

### Requirement: Confirmación atómica del lote
Al confirmar, el cliente SHALL enviar todas las filas normalizadas del lote y una clave de idempotencia en un único request a la API. La API SHALL aplicar el lote mediante una única RPC nueva que revalide los datos revisados y ejecute todas las altas, actualizaciones y cambios de vínculos en una sola transacción de PostgreSQL. Las filas con error de validación SHALL omitirse sin guardar cambios y el resto del lote SHALL aplicarse. La RPC SHALL exigir una nueva revisión si una fila revisada como válida pasó a tener error o una fila revisada con error dejó de tenerlo. Cualquier error de persistencia SHALL impedir que quede guardado algún cambio del lote.

#### Scenario: Lote con filas válidas y filas con error
- **WHEN** el lote confirmado contiene una fila con error y otra con un cambio válido
- **THEN** se guarda el cambio de la fila válida
- **AND** la fila con error no crea ni modifica ningún dato

#### Scenario: Falla una escritura después de aplicar cambios previos
- **WHEN** la RPC crea un producto y actualiza un precio existente, y luego falla el alta de un vínculo del mismo lote
- **THEN** se revierten el producto, el cambio de precio y cualquier otro cambio del lote
- **AND** el resultado indica que la carga no se aplicó

### Requirement: Reintentos idempotentes de la confirmación
La confirmación exitosa SHALL guardar su clave y su resultado en la misma transacción que los cambios. Dentro de la misma empresa, los reintentos del mismo lote con la misma clave SHALL devolver el resultado ya confirmado sin volver a escribir, incluso si llegan en simultáneo. La reutilización de la clave con un lote diferente SHALL rechazarse sin aplicar cambios.

#### Scenario: Se pierde la respuesta de una confirmación exitosa
- **WHEN** PostgreSQL confirma el lote pero el cliente pierde la respuesta y reenvía el mismo lote con la misma clave
- **THEN** el sistema devuelve el resultado original sin repetir altas, actualizaciones ni cambios de vínculos

#### Scenario: Se reutiliza una clave con un lote diferente
- **WHEN** se confirma un lote distinto con una clave ya aplicada dentro de la misma empresa
- **THEN** el sistema rechaza la confirmación sin aplicar cambios

### Requirement: Identidad por código interno
El sistema SHALL identificar productos por código interno dentro de la empresa, nunca por nombre. Un código interno desconocido SHALL generar un alta si la fila trae código y nombre válidos y no tiene conflictos. La carga SHALL preservar los ceros iniciales que estén presentes en el código y no ofrecer renombrar el código de un producto existente.

#### Scenario: El usuario reemplaza el código en el Excel
- **WHEN** se importa un código interno nuevo con un nombre válido
- **THEN** se muestra como alta y, al confirmar, se crea un producto distinto sin cambiar los vínculos, el stock ni el historial del anterior

### Requirement: Actualización del catálogo general
La carga general SHALL poder escribir `Nombre`, `Marca`, `Modelo`, `Descripción`, `Categorías`, `Precio Compra` como costo general y `Precio Venta` como precio general. SHALL NOT crear ni modificar vínculos de proveedores.

#### Scenario: Editar el Excel general y volver a subirlo
- **WHEN** se importa un `Precio Compra` para un producto existente desde el listado general
- **THEN** solo se actualiza su costo general y las referencias de proveedores quedan intactas

### Requirement: Altas y vínculos en una carga de proveedor
La carga de proveedor SHALL actualizar el vínculo existente o crear uno si el producto aún no está asociado. Si debe crear el producto general, SHALL guardarlo junto con su vínculo, sin dejar altas incompletas. SHALL NOT modificar el proveedor predeterminado ni cambiar datos descriptivos de productos existentes desde este flujo.

#### Scenario: Vincular producto existente o crear uno nuevo
- **WHEN** se importan un producto general sin vínculo y otro código nuevo con nombre
- **THEN** se vincula el primero, se crea y vincula el segundo, y los vínculos nuevos no quedan como predeterminados
- **AND** el producto nuevo tiene costo general inicial cero y, si no se informó `Precio Venta`, precio de venta cero informado en el resultado

#### Scenario: Solo se informa la referencia del proveedor
- **WHEN** no viene código interno y el código del proveedor identifica un único vínculo de ese proveedor
- **THEN** se usa ese vínculo aunque la fila no tenga nombre
- **AND** si no hay coincidencia o hay varias, se pide código interno en lugar de adivinar

#### Scenario: El código del proveedor apunta a otro producto
- **WHEN** se informan ambos códigos y el código del proveedor está vinculado a un producto distinto del identificado por el código interno
- **THEN** la fila muestra un conflicto sin mover el vínculo existente

### Requirement: Un único costo con destino contextual
El importador SHALL presentar un único campo `Precio Compra`. En el catálogo general SHALL escribir el costo general; en la ficha de proveedor SHALL escribir solo el costo de referencia del vínculo con el proveedor seleccionado, sin modificar el catálogo general ni otros proveedores.

#### Scenario: Actualizar el costo de un proveedor
- **WHEN** se confirma `Precio Compra` para un producto en el proveedor A
- **THEN** cambia el costo de ese producto en A, pero no el costo general ni el costo registrado para B

### Requirement: Conversión de costos a pesos
Al mapear `Precio Compra`, el sistema SHALL ofrecer ARS o USD con ARS por defecto. Para USD SHALL mostrar una cotización editable y precargar `venta` del endpoint `GET https://dolarapi.com/v1/dolares/blue`. SHALL guardar costos en ARS usando la cotización positiva revisada en la vista previa, sin consultar de nuevo al confirmar.

#### Scenario: Precargar el blue vendedor
- **WHEN** se selecciona USD y DolarApi devuelve `compra: 1640` y `venta: 1660`
- **THEN** el campo se precarga con `1660` y un costo de USD 10 se muestra como ARS 16.600 junto con el importe de origen

#### Scenario: Cotización manual o respuesta tardía
- **WHEN** falla la consulta, llega un valor inválido o el usuario edita la cotización antes de recibir la respuesta
- **THEN** se puede usar una cotización manual válida y una respuesta tardía no la sobrescribe

#### Scenario: Dólar no aplicable
- **WHEN** no se mapea el costo o se elige ARS
- **THEN** no se consulta DolarApi ni se convierte el importe
- **AND** la conversión nunca se aplica a `Precio Venta` ni ajusta IVA o cantidades por empaque

### Requirement: Precio de venta general opcional
El sistema SHALL interpretar `Precio Venta` como precio general incluso al importar desde un proveedor. En ese flujo SHALL advertir el alcance al mapearlo y mostrar los valores anterior y nuevo antes de confirmar. Un cambio de costo SHALL NOT recalcular el precio de venta.

#### Scenario: El usuario agrega Precio Venta al Excel del proveedor
- **WHEN** se mapea una columna `Precio Venta` con cambios
- **THEN** la vista previa indica qué precios generales se modificarán y muestra los importes antes de confirmar

### Requirement: Copia opcional de costos al catálogo general
Solo tras guardar costos de proveedor informados y efectivamente nuevos o modificados, el sistema SHALL ofrecer copiarlos al costo general mediante una confirmación con su propia transacción. SHALL mostrar los valores actual y propuesto, permitir elegir filas y usar el importe ya guardado en ARS. Omitir o fallar la copia SHALL NOT revertir la importación del proveedor.

#### Scenario: Aplicar solo una parte de los costos al catálogo general
- **WHEN** se guardan varios costos de un proveedor y el usuario confirma copiar algunos
- **THEN** solo cambia el costo general de los productos seleccionados, sin reconvertir, modificar precios de venta ni tocar otros proveedores

#### Scenario: Importación sin cambios de costo
- **WHEN** la carga del proveedor no guarda un costo nuevo o modificado
- **THEN** no se ofrece el segundo modal

#### Scenario: Falla la copia de costos después de guardar la carga del proveedor
- **WHEN** ocurre un error de escritura durante la copia de los costos seleccionados
- **THEN** se revierten todos los cambios de costo general de esa copia y se conservan los costos ya guardados para el proveedor

### Requirement: Importación incremental sin impacto en stock
El sistema SHALL preservar los datos existentes cuando una columna no se asigna o una celda está vacía, y distinguir el cero explícito. SHALL NOT borrar productos, desvincular faltantes, crear fichas de stock ni cambiar inventario, saldos u operaciones históricas.

#### Scenario: Reimportar el Excel de inventario por taller
- **WHEN** dos hojas del Excel de inventario contienen el mismo código con datos generales compatibles
- **THEN** se aplica una sola actualización general, ignorando `Físico`, `Disponible`, `Reservado` y `Pendiente`
- **AND** si los valores a modificar se contradicen, se identifican ambas filas y no gana la última hoja

#### Scenario: Vacío y cero no son equivalentes
- **WHEN** una fila tiene una celda de costo vacía y otra trae cero explícito
- **THEN** la primera conserva el costo existente y el cero se muestra como cambio si el costo anterior era distinto

### Requirement: Autorización por alcance y dato
El sistema SHALL respetar el alcance de la empresa y los permisos tanto al revisar como al confirmar. Las altas y cambios generales requieren permiso de edición de productos; los cambios de vínculo requieren permiso de edición de proveedores. El sistema SHALL explicar las acciones no permitidas sin omitirlas silenciosamente.

#### Scenario: Operador con permiso de editar proveedores pero no productos
- **WHEN** el archivo solicita un cambio de vínculo y un cambio de precio general
- **THEN** el sistema identifica el cambio general como no autorizado y rechaza el lote completo
- **AND** no habilita la acción posterior de copiar costos generales
