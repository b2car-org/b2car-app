CREATE OR REPLACE FUNCTION public.rpc_preparar_producto_compra(
  p_taller_id uuid,
  p_proveedor_id uuid,
  p_producto_id uuid,
  p_nombre text DEFAULT NULL,
  p_codigo text DEFAULT NULL,
  p_codigo_proveedor text DEFAULT NULL,
  p_costo_unitario numeric DEFAULT 0,
  p_precio_unitario numeric DEFAULT 0,
  p_categorias text[] DEFAULT '{}'::text[],
  p_stock_minimo integer DEFAULT 0,
  p_stock_maximo integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  v_tenant_id uuid := public.current_tenant_id();
  v_crear boolean := p_nombre IS NOT NULL OR p_codigo IS NOT NULL;
  v_codigo text := upper(btrim(p_codigo));
  v_producto public.productos%ROWTYPE;
  v_vinculo public.productos_proveedores%ROWTYPE;
  v_stock public.stocks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR v_tenant_id IS NULL
    OR NOT public._b2c179_tiene_permiso('operaciones:edit')
    OR NOT public._b2c179_tiene_permiso('productos:view')
    OR (p_proveedor_id IS NOT NULL AND NOT public._b2c179_tiene_permiso('proveedores:edit'))
  THEN
    RAISE EXCEPTION 'Permisos insuficientes para preparar el producto' USING ERRCODE = '42501';
  END IF;

  IF p_producto_id IS NULL OR (
    v_crear AND (nullif(btrim(p_nombre), '') IS NULL OR nullif(v_codigo, '') IS NULL)
  ) THEN
    RAISE EXCEPTION 'Datos del producto incompletos' USING ERRCODE = '22023';
  END IF;

  IF p_stock_minimo IS NULL OR p_stock_maximo IS NULL OR p_stock_minimo < 0 OR p_stock_maximo < 0
    OR (p_stock_maximo <> 0 AND p_stock_minimo > p_stock_maximo)
  THEN
    RAISE EXCEPTION 'Límites de stock inválidos' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT FROM public.talleres WHERE id = p_taller_id AND tenant_id = v_tenant_id)
    OR (
      p_proveedor_id IS NOT NULL
      AND NOT EXISTS (SELECT FROM public.proveedores WHERE id = p_proveedor_id AND tenant_id = v_tenant_id)
    )
  THEN
    RAISE EXCEPTION 'Proveedor o taller inexistente' USING ERRCODE = 'P0002';
  END IF;

  IF v_crear THEN
    IF NOT public._b2c179_tiene_permiso('productos:edit') THEN
      RAISE EXCEPTION 'Permiso insuficiente para crear el producto' USING ERRCODE = '42501';
    END IF;

    IF p_costo_unitario IS NULL OR p_precio_unitario IS NULL
      OR NOT (p_costo_unitario >= 0 AND p_costo_unitario < 'Infinity'::numeric)
      OR NOT (p_precio_unitario >= 0 AND p_precio_unitario < 'Infinity'::numeric)
    THEN
      RAISE EXCEPTION 'Precios de catálogo inválidos' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.productos (id, tenant_id, codigo, nombre, costo_unitario, precio_unitario, categorias)
    VALUES (
      p_producto_id, v_tenant_id, v_codigo, btrim(p_nombre),
      p_costo_unitario, p_precio_unitario, coalesce(p_categorias, '{}'::text[])
    )
    ON CONFLICT DO NOTHING;
  END IF;

  SELECT * INTO v_producto FROM public.productos
  WHERE id = p_producto_id AND tenant_id = v_tenant_id;

  IF NOT FOUND THEN
    IF v_crear THEN
      RAISE EXCEPTION 'Ya existe un producto con ese código interno' USING ERRCODE = '23505';
    END IF;
    RAISE EXCEPTION 'Producto inexistente' USING ERRCODE = 'P0002';
  END IF;

  IF v_crear AND (v_producto.codigo <> v_codigo OR v_producto.nombre <> btrim(p_nombre)) THEN
    RAISE EXCEPTION 'El identificador ya corresponde a otro producto' USING ERRCODE = '23505';
  END IF;

  IF p_proveedor_id IS NOT NULL THEN
    INSERT INTO public.productos_proveedores (tenant_id, producto_id, proveedor_id, codigo_proveedor)
    VALUES (v_tenant_id, p_producto_id, p_proveedor_id, nullif(btrim(p_codigo_proveedor), ''))
    ON CONFLICT (tenant_id, producto_id, proveedor_id) DO NOTHING;

    SELECT * INTO v_vinculo FROM public.productos_proveedores
    WHERE tenant_id = v_tenant_id AND producto_id = p_producto_id AND proveedor_id = p_proveedor_id;
  END IF;

  SELECT * INTO v_stock FROM public.stocks
  WHERE tenant_id = v_tenant_id AND producto_id = p_producto_id AND taller_id = p_taller_id;

  IF NOT FOUND THEN
    IF NOT public._b2c179_tiene_permiso('productos:edit') THEN
      RAISE EXCEPTION 'Permiso insuficiente para configurar el stock del taller' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.stocks (tenant_id, producto_id, taller_id, stock_minimo, stock_maximo)
    VALUES (v_tenant_id, p_producto_id, p_taller_id, p_stock_minimo, p_stock_maximo)
    ON CONFLICT (taller_id, producto_id) DO NOTHING;

    SELECT * INTO v_stock FROM public.stocks
    WHERE tenant_id = v_tenant_id AND producto_id = p_producto_id AND taller_id = p_taller_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No se encontró la ficha de stock' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'productoId', v_producto.id,
    'stockId', v_stock.id,
    'nombre', v_producto.nombre,
    'codigo', v_producto.codigo,
    'codigoProveedor', v_vinculo.codigo_proveedor,
    'costoReferencia', v_vinculo.costo_referencia,
    'costoUnitario', v_producto.costo_unitario,
    'precioUnitario', v_producto.precio_unitario,
    'ivaAlicuotaId', v_producto.iva_alicuota_id,
    'stockActual', v_stock.cantidad,
    'stockReservado', v_stock.cantidad_reservada,
    'stockPendiente', v_stock.cantidad_pendiente
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.rpc_preparar_producto_compra(uuid, uuid, uuid, text, text, text, numeric, numeric, text[], integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_preparar_producto_compra(uuid, uuid, uuid, text, text, text, numeric, numeric, text[], integer, integer) TO authenticated;
