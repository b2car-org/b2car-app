CREATE SCHEMA IF NOT EXISTS catalogo_privado;

CREATE TABLE catalogo_privado.confirmaciones (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  clave uuid NOT NULL,
  proveedor_id uuid,
  huella bytea NOT NULL,
  requiere_productos boolean NOT NULL DEFAULT false,
  requiere_proveedores boolean NOT NULL DEFAULT false,
  resultado jsonb,
  PRIMARY KEY (tenant_id, clave)
);

ALTER TABLE catalogo_privado.confirmaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON SCHEMA catalogo_privado FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA catalogo_privado TO authenticated;

CREATE FUNCTION catalogo_privado.validar_lote(p_filas jsonb, p_moneda text, p_cotizacion numeric)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF jsonb_typeof(p_filas) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'El lote debe incluir filas' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_filas) NOT BETWEEN 1 AND 12000 OR octet_length(p_filas::text) > 4500000 THEN
    RAISE EXCEPTION 'El lote excede los límites de la importación' USING ERRCODE = '22023';
  END IF;
  IF p_moneda IS NULL OR p_moneda NOT IN ('ARS', 'USD') OR (
    p_moneda = 'USD' AND (p_cotizacion IS NULL OR NOT (p_cotizacion > 0 AND p_cotizacion < 'Infinity'::numeric))
  ) THEN
    RAISE EXCEPTION 'Ingresá una cotización válida mayor que cero para USD' USING ERRCODE = '22023';
  END IF;
END;
$$;

CREATE FUNCTION catalogo_privado.planificar(
  p_tenant uuid, p_proveedor uuid, p_filas jsonb, p_moneda text, p_cotizacion numeric,
  p_edita_productos boolean, p_edita_proveedores boolean
)
RETURNS TABLE (producto_id uuid, vinculo_id uuid, costo_general numeric, parche jsonb, vista jsonb)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH entrada AS MATERIALIZED (
    SELECT (ordinalidad - 1)::int AS indice, fila,
      nullif(upper(btrim(fila->>'codigo')), '') AS codigo,
      CASE WHEN p_proveedor IS NOT NULL THEN nullif(btrim(fila->>'codigoProveedor'), '') END AS referencia,
      CASE WHEN jsonb_typeof(fila->'compra') = 'number' THEN
        CASE WHEN p_moneda = 'USD' THEN round((fila->>'compra')::numeric * p_cotizacion, 2)
          WHEN p_proveedor IS NOT NULL THEN round((fila->>'compra')::numeric, 2)
          ELSE (fila->>'compra')::numeric END
      END AS compra,
      CASE WHEN jsonb_typeof(fila->'venta') = 'number' THEN (fila->>'venta')::numeric END AS venta
    FROM jsonb_array_elements(p_filas) WITH ORDINALITY AS datos(fila, ordinalidad)
  ), referencias AS (
    SELECT btrim(v.codigo_proveedor) AS referencia, array_agg(v.producto_id ORDER BY v.producto_id) AS ids
    FROM public.productos_proveedores v
    WHERE v.tenant_id = p_tenant AND v.proveedor_id = p_proveedor
      AND btrim(v.codigo_proveedor) IN (SELECT referencia FROM entrada)
    GROUP BY btrim(v.codigo_proveedor)
  ), identificadas AS (
    SELECT e.*, coalesce(e.codigo, externo.codigo) AS codigo_final,
      coalesce(interno.id, externo.id) AS id,
      CASE
        WHEN e.fila ? 'error' THEN e.fila->>'error'
        WHEN e.codigo IS NULL AND p_proveedor IS NULL THEN 'Falta el código interno.'
        WHEN e.codigo IS NULL AND externo.id IS NULL THEN 'Ingresá el código interno. La referencia no identifica un vínculo único de este proveedor.'
        WHEN e.codigo IS NOT NULL AND refs.ids IS NOT NULL AND (interno.id IS NULL OR EXISTS (
          SELECT FROM unnest(refs.ids) AS ref(id) WHERE ref.id <> interno.id
        )) THEN 'El código del proveedor ya está vinculado a otro producto.'
        WHEN e.fila ? 'compra' AND (e.compra IS NULL OR (e.fila->>'compra')::numeric < 0
          OR (p_proveedor IS NOT NULL AND e.compra >= 1000000000000)) THEN 'Precio Compra debe ser un importe no negativo dentro del rango admitido.'
        WHEN e.fila ? 'venta' AND (e.venta IS NULL OR e.venta < 0) THEN 'Precio Venta debe ser un importe no negativo.'
        WHEN e.fila ? 'categorias' AND jsonb_typeof(e.fila->'categorias') <> 'array' THEN 'Las categorías deben ser una lista.'
      END AS error
    FROM entrada e
    LEFT JOIN referencias refs ON refs.referencia = e.referencia
    LEFT JOIN public.productos interno ON interno.tenant_id = p_tenant AND interno.codigo = e.codigo
    LEFT JOIN public.productos externo ON externo.tenant_id = p_tenant AND externo.id = refs.ids[1]
      AND e.codigo IS NULL AND cardinality(refs.ids) = 1
  ), validas AS MATERIALIZED (
    SELECT i.*, jsonb_strip_nulls(jsonb_build_object(
      'nombre', CASE WHEN p_proveedor IS NULL OR i.id IS NULL THEN nullif(btrim(i.fila->>'nombre'), '') END,
      'marca', CASE WHEN p_proveedor IS NULL THEN nullif(btrim(i.fila->>'marca'), '') END,
      'modelo', CASE WHEN p_proveedor IS NULL THEN nullif(btrim(i.fila->>'modelo'), '') END,
      'descripcion', CASE WHEN p_proveedor IS NULL THEN nullif(btrim(i.fila->>'descripcion'), '') END,
      'categorias', CASE WHEN p_proveedor IS NULL THEN i.fila->'categorias' END,
      'codigoProveedor', i.referencia, 'compra', i.compra, 'venta', i.venta
    )) AS datos
    FROM identificadas i WHERE i.error IS NULL
  ), celdas AS (
    SELECT v.codigo_final, celda.key, min(celda.value::text)::jsonb AS valor,
      count(DISTINCT celda.value) > 1 AS conflicto
    FROM validas v CROSS JOIN LATERAL jsonb_each(v.datos) AS celda
    GROUP BY v.codigo_final, celda.key
  ), agrupadas AS (
    SELECT v.codigo_final AS codigo, v.id, array_agg(v.indice ORDER BY v.indice) AS indices
    FROM validas v GROUP BY v.codigo_final, v.id
  ), candidatas AS (
    SELECT a.*, coalesce(datos.campos, '{}'::jsonb) AS propuesto, datos.conflicto,
      v.id AS link_id, coalesce(p.precio_unitario, 0) AS venta_actual, coalesce(p.costo_unitario, 0) AS costo_general,
      jsonb_build_object(
        'nombre', p.nombre, 'marca', p.marca, 'modelo', p.modelo, 'descripcion', p.descripcion,
        'categorias', coalesce(p.categorias, '{}'::text[]), 'codigoProveedor', v.codigo_proveedor,
        'compra', CASE WHEN p_proveedor IS NULL THEN coalesce(p.costo_unitario, 0) ELSE coalesce(v.costo_referencia, 0) END,
        'venta', coalesce(p.precio_unitario, 0)
      ) AS actual
    FROM agrupadas a
    LEFT JOIN (
      SELECT codigo_final, jsonb_object_agg(key, valor) AS campos,
        string_agg(key, ', ' ORDER BY key) FILTER (WHERE conflicto) AS conflicto
      FROM celdas GROUP BY codigo_final
    ) datos ON datos.codigo_final = a.codigo
    LEFT JOIN public.productos p ON p.tenant_id = p_tenant AND p.id = a.id
    LEFT JOIN LATERAL (
      SELECT id, codigo_proveedor, costo_referencia FROM public.productos_proveedores
      WHERE p_proveedor IS NOT NULL AND a.id IS NOT NULL
        AND tenant_id = p_tenant AND producto_id = a.id AND proveedor_id = p_proveedor
      LIMIT 1
    ) v ON true
  ), cambios AS (
    SELECT c.*, coalesce(d.parche, '{}'::jsonb) AS cambios,
      coalesce(d.anteriores, '{}'::jsonb) AS anteriores,
      coalesce(d.campos, '[]'::jsonb) AS campos,
      c.id IS NULL AS alta, p_proveedor IS NOT NULL AND c.link_id IS NULL AS vinculo,
      CASE
        WHEN c.conflicto IS NOT NULL THEN 'Hay valores distintos para el mismo código en las filas indicadas.'
        WHEN c.id IS NULL AND NOT (c.propuesto ? 'nombre') THEN 'Ingresá un nombre para dar de alta el producto.'
        WHEN c.propuesto ? 'categorias' AND EXISTS (
          SELECT FROM jsonb_array_elements_text(c.propuesto->'categorias') AS categoria(nombre)
          WHERE NOT (c.actual->'categorias' ? categoria.nombre) AND categoria.nombre NOT IN (
            'Aceites y Lubricantes', 'Filtros', 'Frenos', 'Suspensión', 'Motor', 'Eléctrico',
            'Carrocería', 'Neumáticos', 'Herramientas', 'Accesorios'
          )
        ) THEN 'Hay categorías desconocidas. Usá los nombres del catálogo separados por punto y coma.'
        WHEN NOT p_edita_productos AND (c.id IS NULL OR (CASE WHEN p_proveedor IS NULL
          THEN d.parche IS NOT NULL ELSE d.parche ? 'venta' END)) THEN 'Se requiere permiso para editar productos.'
        WHEN p_proveedor IS NOT NULL AND NOT p_edita_proveedores AND (
          c.link_id IS NULL OR d.parche ?| ARRAY['compra', 'codigoProveedor']
        ) THEN 'Se requiere permiso para editar proveedores.'
      END AS error
    FROM candidatas c CROSS JOIN LATERAL (
      SELECT jsonb_object_agg(key, value) FILTER (WHERE value IS DISTINCT FROM c.actual->key) AS parche,
        jsonb_object_agg(key, c.actual->key) AS anteriores,
        jsonb_agg(key ORDER BY key) FILTER (WHERE value IS DISTINCT FROM c.actual->key) AS campos
      FROM jsonb_each(c.propuesto)
    ) d
  ), revisadas AS (
    SELECT c.*, (propuesto ? 'codigoProveedor') AND count(*) OVER (PARTITION BY propuesto->>'codigoProveedor') > 1 AS referencia_repetida
    FROM cambios c
  )
  SELECT c.id, c.link_id, c.costo_general, c.cambios,
    jsonb_build_object('indices', c.indices, 'codigo', c.codigo) || CASE
      WHEN c.error IS NOT NULL OR c.referencia_repetida THEN
        jsonb_build_object('error', coalesce(c.error, 'El código del proveedor se asignó a distintos productos dentro del lote.'))
      ELSE jsonb_strip_nulls(jsonb_build_object(
        'alta', CASE WHEN c.alta THEN true END, 'vinculo', CASE WHEN c.vinculo THEN true END,
        'campos', CASE WHEN c.campos <> '[]'::jsonb THEN c.campos END,
        'compra', CASE WHEN c.cambios ? 'compra' OR (c.vinculo AND c.propuesto ? 'compra')
          THEN jsonb_build_array(c.actual->'compra', c.propuesto->'compra') END,
        'venta', CASE WHEN c.cambios ? 'venta' THEN jsonb_build_array(c.venta_actual, c.propuesto->'venta') END,
        'revision', encode(sha256(convert_to(jsonb_build_array(
          p_tenant, p_proveedor, c.codigo, c.id, c.link_id, c.indices, c.propuesto, c.anteriores
        )::text, 'UTF8')), 'hex')
      )) END
  FROM revisadas c
  UNION ALL
  SELECT NULL::uuid, NULL::uuid, NULL::numeric, '{}'::jsonb, jsonb_build_object('indices', ARRAY[i.indice], 'error', i.error)
  FROM identificadas i WHERE i.error IS NOT NULL;
$$;

CREATE FUNCTION catalogo_privado.importar(
  p_proveedor uuid, p_filas jsonb, p_moneda text, p_cotizacion numeric,
  p_clave uuid, p_revisiones jsonb
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_tenant uuid := public.current_tenant_id();
  v_productos boolean := public._b2c179_tiene_permiso('productos:edit');
  v_proveedores boolean := public._b2c179_tiene_permiso('proveedores:edit');
  v_huella bytea;
  v_previa jsonb;
  v_plan jsonb;
  v_confirmacion catalogo_privado.confirmaciones%ROWTYPE;
  v_fila jsonb;
  v_resultado jsonb;
BEGIN
  IF auth.uid() IS NULL OR v_tenant IS NULL OR NOT public._b2c179_tiene_permiso(
    CASE WHEN p_proveedor IS NULL THEN 'productos:view' ELSE 'proveedores:view' END
  ) THEN
    RAISE EXCEPTION 'No tenés permiso para acceder al catálogo' USING ERRCODE = '42501';
  END IF;
  PERFORM catalogo_privado.validar_lote(p_filas, p_moneda, p_cotizacion);

  IF p_clave IS NULL AND p_proveedor IS NOT NULL AND NOT EXISTS (
    SELECT FROM public.proveedores WHERE id = p_proveedor AND tenant_id = v_tenant
  ) THEN
    RAISE EXCEPTION 'Proveedor inexistente' USING ERRCODE = 'P0002';
  END IF;

  IF p_clave IS NOT NULL THEN
    IF jsonb_typeof(p_revisiones) IS DISTINCT FROM 'object' OR octet_length(p_revisiones::text) > 1000000 THEN
      RAISE EXCEPTION 'Faltan los datos revisados del lote' USING ERRCODE = '22023';
    END IF;
    v_huella := sha256(convert_to(jsonb_build_array(p_proveedor, p_filas, p_moneda, p_cotizacion, p_revisiones)::text, 'UTF8'));
    INSERT INTO catalogo_privado.confirmaciones (tenant_id, clave, proveedor_id, huella)
    VALUES (v_tenant, p_clave, p_proveedor, v_huella)
    ON CONFLICT (tenant_id, clave) DO NOTHING;

    SELECT * INTO v_confirmacion FROM catalogo_privado.confirmaciones
    WHERE tenant_id = v_tenant AND clave = p_clave FOR UPDATE;

    IF v_confirmacion.huella <> v_huella THEN
      RAISE EXCEPTION 'La clave de confirmación ya se usó para otro lote' USING ERRCODE = '23505';
    END IF;
    IF v_confirmacion.resultado IS NOT NULL THEN
      IF (v_confirmacion.requiere_productos AND NOT v_productos) OR (v_confirmacion.requiere_proveedores AND NOT v_proveedores) THEN
        RAISE EXCEPTION 'Ya no tenés permiso para confirmar este lote' USING ERRCODE = '42501';
      END IF;
      RETURN CASE WHEN v_productos THEN v_confirmacion.resultado
        ELSE jsonb_set(v_confirmacion.resultado, '{costos}', '[]'::jsonb) END;
    END IF;

    IF p_proveedor IS NOT NULL THEN
      -- Keep both existing references and gaps stable. New links acquire an FK lock on the supplier.
      PERFORM 1 FROM public.proveedores WHERE tenant_id = v_tenant AND id = p_proveedor FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Proveedor inexistente' USING ERRCODE = 'P0002'; END IF;
      PERFORM 1 FROM public.productos_proveedores WHERE tenant_id = v_tenant AND proveedor_id = p_proveedor ORDER BY id FOR UPDATE;
    END IF;

    -- Codes that don't exist yet are protected by the existing (tenant_id, codigo) uniqueness constraint.
    PERFORM 1 FROM public.productos p WHERE p.tenant_id = v_tenant AND (
      p.codigo IN (SELECT upper(btrim(fila->>'codigo')) FROM jsonb_array_elements(p_filas) AS filas(fila)) OR
      p.id IN (SELECT v.producto_id FROM public.productos_proveedores v
        WHERE v.tenant_id = v_tenant AND v.proveedor_id = p_proveedor
          AND btrim(v.codigo_proveedor) IN (SELECT btrim(fila->>'codigoProveedor') FROM jsonb_array_elements(p_filas) AS filas(fila)))
    ) ORDER BY p.id FOR UPDATE;
  END IF;

  -- Las filas con error no se escriben: el plan de escritura solo incluye las filas válidas.
  SELECT jsonb_agg(plan.vista ORDER BY (plan.vista->'indices'->>0)::int),
    CASE WHEN p_clave IS NOT NULL THEN jsonb_agg(jsonb_build_object(
      'id', coalesce(plan.producto_id, gen_random_uuid()), 'link_id', plan.vinculo_id,
      'codigo', plan.vista->>'codigo', 'parche', plan.parche, 'costo_general', plan.costo_general,
      'alta', plan.producto_id IS NULL, 'vinculo', plan.vista ? 'vinculo',
      'venta_cero', p_proveedor IS NOT NULL AND plan.vista ? 'alta' AND coalesce((plan.parche->>'venta')::numeric, 0) = 0,
      'cambio_costo', plan.vista ? 'compra' AND p_proveedor IS NOT NULL
    )) FILTER (WHERE NOT (plan.vista ? 'error')) END
  INTO v_previa, v_plan
  FROM catalogo_privado.planificar(v_tenant, p_proveedor, p_filas, p_moneda, p_cotizacion, v_productos, v_proveedores) plan;

  IF p_clave IS NULL THEN
    RETURN jsonb_build_object('filas', v_previa, 'puedeCopiar', v_productos AND p_proveedor IS NOT NULL);
  END IF;

  -- Una fila con error no tiene 'revision': solo coincide si el cliente la revisó también con error (sin huella).
  -- Una fila revisada como válida que ahora falla, o al revés, exige una nueva revisión.
  SELECT fila INTO v_fila FROM jsonb_array_elements(v_previa) AS filas(fila)
  WHERE (p_revisiones->>(fila->'indices'->>0)) IS DISTINCT FROM (fila->>'revision') LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'El lote requiere una nueva revisión. %', coalesce(v_fila->>'error', 'Cambió un dato revisado.')
      USING ERRCODE = '40001', DETAIL = v_fila->'indices'->>0;
  END IF;

  UPDATE public.productos p SET
    nombre = coalesce(plan.parche->>'nombre', p.nombre), marca = coalesce(plan.parche->>'marca', p.marca),
    modelo = coalesce(plan.parche->>'modelo', p.modelo), descripcion = coalesce(plan.parche->>'descripcion', p.descripcion),
    categorias = CASE WHEN plan.parche ? 'categorias' THEN ARRAY(SELECT jsonb_array_elements_text(plan.parche->'categorias')) ELSE p.categorias END,
    costo_unitario = CASE WHEN p_proveedor IS NULL THEN coalesce((plan.parche->>'compra')::numeric, p.costo_unitario) ELSE p.costo_unitario END,
    precio_unitario = coalesce((plan.parche->>'venta')::numeric, p.precio_unitario)
  FROM jsonb_to_recordset(v_plan) AS plan(id uuid, parche jsonb, alta boolean)
  WHERE p.tenant_id = v_tenant AND p.id = plan.id AND NOT plan.alta AND (
    (p_proveedor IS NULL AND plan.parche <> '{}'::jsonb) OR plan.parche ? 'venta'
  );

  INSERT INTO public.productos (id, tenant_id, codigo, nombre, marca, modelo, descripcion, categorias, costo_unitario, precio_unitario)
  SELECT id, v_tenant, codigo, parche->>'nombre', parche->>'marca', parche->>'modelo', parche->>'descripcion',
    ARRAY(SELECT jsonb_array_elements_text(parche->'categorias')),
    CASE WHEN p_proveedor IS NULL THEN coalesce((parche->>'compra')::numeric, 0) ELSE 0 END,
    coalesce((parche->>'venta')::numeric, 0)
  FROM jsonb_to_recordset(v_plan) AS plan(id uuid, codigo text, parche jsonb, alta boolean) WHERE alta;

  IF p_proveedor IS NOT NULL THEN
    UPDATE public.productos_proveedores v SET
      codigo_proveedor = coalesce(plan.parche->>'codigoProveedor', v.codigo_proveedor),
      costo_referencia = coalesce((plan.parche->>'compra')::numeric, v.costo_referencia)
    FROM jsonb_to_recordset(v_plan) AS plan(link_id uuid, parche jsonb)
    WHERE v.tenant_id = v_tenant AND v.proveedor_id = p_proveedor AND v.id = plan.link_id
      AND plan.link_id IS NOT NULL AND plan.parche ?| ARRAY['compra', 'codigoProveedor'];

    INSERT INTO public.productos_proveedores (tenant_id, proveedor_id, producto_id, codigo_proveedor, costo_referencia)
    SELECT v_tenant, p_proveedor, id, parche->>'codigoProveedor', coalesce((parche->>'compra')::numeric, 0)
    FROM jsonb_to_recordset(v_plan) AS plan(id uuid, parche jsonb, vinculo boolean) WHERE vinculo;
  END IF;

  SELECT jsonb_build_object(
    'altas', count(*) FILTER (WHERE alta),
    'cambios', count(*) FILTER (WHERE NOT alta AND NOT vinculo AND parche <> '{}'::jsonb),
    'vinculos', count(*) FILTER (WHERE vinculo),
    'sinCambios', count(*) FILTER (WHERE NOT alta AND NOT vinculo AND parche = '{}'::jsonb),
    'ventaCero', coalesce(jsonb_agg(plan.codigo ORDER BY plan.codigo) FILTER (WHERE venta_cero), '[]'::jsonb),
    'costos', coalesce(jsonb_agg(jsonb_build_object('id', plan.id, 'codigo', plan.codigo, 'actual', plan.costo_general,
      'nuevo', coalesce((parche->>'compra')::numeric, 0)) ORDER BY plan.codigo) FILTER (WHERE cambio_costo), '[]'::jsonb)
  ), coalesce(bool_or(alta OR parche ? 'venta' OR (p_proveedor IS NULL AND parche <> '{}'::jsonb)), false),
    coalesce(bool_or(p_proveedor IS NOT NULL AND (vinculo OR parche ?| ARRAY['compra', 'codigoProveedor'])), false)
  INTO v_resultado, v_confirmacion.requiere_productos, v_confirmacion.requiere_proveedores
  FROM jsonb_to_recordset(v_plan) AS plan(id uuid, codigo text, parche jsonb, costo_general numeric,
    alta boolean, vinculo boolean, venta_cero boolean, cambio_costo boolean);

  UPDATE catalogo_privado.confirmaciones SET resultado = v_resultado,
    requiere_productos = v_confirmacion.requiere_productos, requiere_proveedores = v_confirmacion.requiere_proveedores
  WHERE tenant_id = v_tenant AND clave = p_clave;

  RETURN CASE WHEN v_productos THEN v_resultado ELSE jsonb_set(v_resultado, '{costos}', '[]'::jsonb) END;
END;
$$;

CREATE FUNCTION catalogo_privado.copiar(p_proveedor uuid, p_clave uuid, p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_tenant uuid := public.current_tenant_id();
  v_costos jsonb;
  v_codigo text;
  v_actualizados integer;
BEGIN
  IF auth.uid() IS NULL OR v_tenant IS NULL OR NOT public._b2c179_tiene_permiso('productos:edit')
    OR NOT public._b2c179_tiene_permiso('proveedores:view') THEN
    RAISE EXCEPTION 'Se requiere permiso para editar productos' USING ERRCODE = '42501';
  END IF;

  SELECT resultado->'costos' INTO v_costos FROM catalogo_privado.confirmaciones
  WHERE tenant_id = v_tenant AND clave = p_clave AND proveedor_id = p_proveedor;
  IF v_costos IS NULL THEN RAISE EXCEPTION 'No se encontró la importación confirmada' USING ERRCODE = 'P0002'; END IF;

  IF p_items IS NULL THEN
    RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'codigo', p.codigo, 'actual', p.costo_unitario, 'nuevo', c.nuevo) ORDER BY p.codigo)
      FROM jsonb_to_recordset(v_costos) AS c(id uuid, nuevo numeric)
      JOIN public.productos p ON p.id = c.id AND p.tenant_id = v_tenant), '[]'::jsonb);
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 12000 THEN
    RAISE EXCEPTION 'Seleccioná costos de la importación confirmada' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT FROM jsonb_to_recordset(p_items) AS item(id uuid, actual numeric)
    LEFT JOIN jsonb_to_recordset(v_costos) AS c(id uuid) USING (id)
    GROUP BY item.id HAVING count(*) > 1 OR count(c.id) = 0 OR count(item.actual) = 0
  ) THEN
    RAISE EXCEPTION 'La selección debe pertenecer a la importación confirmada' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.productos p WHERE p.tenant_id = v_tenant
    AND p.id IN (SELECT item.id FROM jsonb_to_recordset(p_items) AS item(id uuid)) ORDER BY p.id FOR UPDATE;

  SELECT coalesce(p.codigo, c.codigo) INTO v_codigo FROM jsonb_to_recordset(p_items) AS item(id uuid, actual numeric)
  JOIN jsonb_to_recordset(v_costos) AS c(id uuid, codigo text) USING (id)
  LEFT JOIN public.productos p ON p.id = item.id AND p.tenant_id = v_tenant
  WHERE p.costo_unitario IS DISTINCT FROM item.actual LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Cambió el costo general de %. Revisá los costos actualizados.', v_codigo USING ERRCODE = '40001';
  END IF;

  UPDATE public.productos p SET costo_unitario = c.nuevo
  FROM jsonb_to_recordset(p_items) AS item(id uuid)
  JOIN jsonb_to_recordset(v_costos) AS c(id uuid, nuevo numeric) USING (id)
  WHERE p.tenant_id = v_tenant AND p.id = item.id AND p.costo_unitario <> c.nuevo;
  GET DIAGNOSTICS v_actualizados = ROW_COUNT;
  RETURN jsonb_build_object('actualizados', v_actualizados);
END;
$$;

CREATE FUNCTION public.rpc_importar_catalogo_productos(
  p_proveedor uuid, p_filas jsonb, p_moneda text, p_cotizacion numeric, p_clave uuid, p_revisiones jsonb
)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT catalogo_privado.importar(p_proveedor, p_filas, p_moneda, p_cotizacion, p_clave, p_revisiones);
$$;

CREATE FUNCTION public.rpc_copiar_costos_catalogo(p_proveedor uuid, p_clave uuid, p_items jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT catalogo_privado.copiar(p_proveedor, p_clave, p_items);
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA catalogo_privado FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_importar_catalogo_productos(uuid, jsonb, text, numeric, uuid, jsonb),
  public.rpc_copiar_costos_catalogo(uuid, uuid, jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION catalogo_privado.importar(uuid, jsonb, text, numeric, uuid, jsonb), catalogo_privado.copiar(uuid, uuid, jsonb),
  public.rpc_importar_catalogo_productos(uuid, jsonb, text, numeric, uuid, jsonb), public.rpc_copiar_costos_catalogo(uuid, uuid, jsonb) TO authenticated;
