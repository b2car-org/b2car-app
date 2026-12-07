BEGIN;

SELECT set_config('request.jwt.claims', '{"sub":"9efc4a18-d403-471d-bf6e-8aa38989b202","tenant_id":"41f77daa-c362-44b3-8915-3c7a79aa6701","user_role":"admin","plan_sub":"PRO"}', true);

INSERT INTO public.tenants (id, nombre, plan_sub) VALUES
  (public.current_tenant_id(), 'Prueba de carga masiva', 'PRO'),
  ('41f77daa-c362-44b3-8915-3c7a79aa6702', 'Otra empresa', 'PRO');
INSERT INTO public.talleres (id, tenant_id, nombre, ubicacion) VALUES
  ('41f77daa-c362-44b3-8915-3c7a79aa6703', public.current_tenant_id(), 'Taller de prueba', 'CABA');
INSERT INTO public.proveedores (id, tenant_id, nombre) VALUES
  ('41f77daa-c362-44b3-8915-3c7a79aa6704', public.current_tenant_id(), 'Proveedor A'),
  ('41f77daa-c362-44b3-8915-3c7a79aa6705', public.current_tenant_id(), 'Proveedor B'),
  ('41f77daa-c362-44b3-8915-3c7a79aa6706', '41f77daa-c362-44b3-8915-3c7a79aa6702', 'Proveedor C');

CREATE FUNCTION pg_temp.revisiones(p_vista jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_object_agg(fila->'indices'->>0, fila->>'revision') FROM jsonb_array_elements(p_vista->'filas') AS filas(fila);
$$;

CREATE FUNCTION pg_temp.fallar_vinculo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.codigo_proveedor = 'FALLA-CARGA' THEN
    ASSERT EXISTS (SELECT FROM public.productos WHERE tenant_id = NEW.tenant_id AND codigo = 'NUEVO');
    ASSERT (SELECT precio_unitario FROM public.productos WHERE tenant_id = NEW.tenant_id AND codigo = '0001') = 300;
    RAISE EXCEPTION 'Fallo después de las escrituras de productos' USING ERRCODE = 'P9001';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION pg_temp.fallar_copia() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.catalogo_prueba_fallar_copia', true) = 'on' AND NEW.costo_unitario <> OLD.costo_unitario THEN
    IF current_setting('app.catalogo_prueba_primera_escritura', true) = 'on' THEN
      RAISE EXCEPTION 'Fallo después de la primera copia' USING ERRCODE = 'P9002';
    END IF;
    PERFORM set_config('app.catalogo_prueba_primera_escritura', 'on', true);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER catalogo_prueba_vinculo BEFORE INSERT ON public.productos_proveedores
  FOR EACH ROW EXECUTE FUNCTION pg_temp.fallar_vinculo();
CREATE TRIGGER catalogo_prueba_copia BEFORE UPDATE ON public.productos
  FOR EACH ROW EXECUTE FUNCTION pg_temp.fallar_copia();

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  tenant uuid := public.current_tenant_id();
  taller uuid := '41f77daa-c362-44b3-8915-3c7a79aa6703';
  proveedor_a uuid := '41f77daa-c362-44b3-8915-3c7a79aa6704';
  proveedor_b uuid := '41f77daa-c362-44b3-8915-3c7a79aa6705';
  proveedor_ajeno uuid := '41f77daa-c362-44b3-8915-3c7a79aa6706';
  producto_a uuid := gen_random_uuid();
  producto_b uuid := gen_random_uuid();
  producto_c uuid := gen_random_uuid();
  clave uuid;
  lote jsonb;
  previa jsonb;
  revision jsonb;
  resultado jsonb;
  stock_antes jsonb;
  compra jsonb;
BEGIN
  INSERT INTO public.productos (id, tenant_id, codigo, nombre, costo_unitario, precio_unitario) VALUES
    (producto_a, tenant, '0001', 'Filtro', 120, 250),
    (producto_b, tenant, '0002', 'Motor', 80, 200),
    (producto_c, tenant, '0003', 'Otro motor', 90, 300);
  INSERT INTO public.stocks (tenant_id, taller_id, producto_id) VALUES (tenant, taller, producto_a);
  PERFORM set_config('app.stock_ledger_write', 'on', true);
  UPDATE public.stocks SET cantidad = 4 WHERE producto_id = producto_a;
  SELECT to_jsonb(s) INTO stock_antes FROM public.stocks s WHERE s.producto_id = producto_a;

  INSERT INTO public.productos_proveedores (tenant_id, producto_id, proveedor_id, codigo_proveedor, costo_referencia, es_predeterminado) VALUES
    (tenant, producto_a, proveedor_a, 'PN001', 70, true),
    (tenant, producto_a, proveedor_b, 'PN001', 12, false),
    (tenant, producto_b, proveedor_b, 'AMBIGUA', 22, false),
    (tenant, producto_c, proveedor_b, 'AMBIGUA', 22, false);

  previa := public.rpc_importar_catalogo_productos(proveedor_b, '[{"codigoProveedor":"AMBIGUA","compra":4}]', 'ARS', NULL, NULL, NULL);
  ASSERT previa->'filas'->0 ? 'error';
  previa := public.rpc_importar_catalogo_productos(proveedor_a, '[{"codigo":"0002","codigoProveedor":"PN001"}]', 'ARS', NULL, NULL, NULL);
  ASSERT previa->'filas'->0 ? 'error';
  BEGIN
    PERFORM public.rpc_importar_catalogo_productos(proveedor_ajeno, '[{"codigo":"0001"}]', 'ARS', NULL, NULL, NULL);
    RAISE EXCEPTION 'El proveedor de otra empresa fue visible';
  EXCEPTION WHEN no_data_found THEN NULL;
  END;

  lote := '[{"codigo":"0001","compra":0,"s":0,"r":2},{"codigo":"0001","compra":5,"s":1,"r":2}]';
  previa := public.rpc_importar_catalogo_productos(NULL, lote, 'ARS', NULL, NULL, NULL);
  ASSERT previa->'filas'->0 ? 'error' AND previa->'filas'->0->'indices' = '[0,1]'::jsonb;
  lote := '[{"codigo":"0001","compra":0,"s":0,"r":2},{"codigo":"0001","compra":0,"s":1,"r":2},{"codigo":"0002"}]';
  previa := public.rpc_importar_catalogo_productos(NULL, lote, 'ARS', NULL, NULL, NULL);
  ASSERT previa->'filas'->0->'compra' = '[120,0]'::jsonb;
  ASSERT NOT (previa->'filas'->1 ? 'compra');
  resultado := public.rpc_importar_catalogo_productos(NULL, lote, 'ARS', NULL, gen_random_uuid(), pg_temp.revisiones(previa));
  ASSERT resultado->>'cambios' = '1' AND resultado->>'sinCambios' = '1';
  ASSERT (SELECT costo_unitario FROM public.productos WHERE id = producto_b) = 80;
  ASSERT (SELECT costo_referencia FROM public.productos_proveedores WHERE producto_id = producto_a AND proveedor_id = proveedor_a) = 70;

  lote := '[{"codigo":"NUEVO","nombre":"Escobilla","codigoProveedor":"FALLA-CARGA"},{"codigo":"0001","venta":300}]';
  previa := public.rpc_importar_catalogo_productos(proveedor_a, lote, 'ARS', NULL, NULL, NULL);
  clave := gen_random_uuid();
  BEGIN
    PERFORM public.rpc_importar_catalogo_productos(proveedor_a, lote, 'ARS', NULL, clave, pg_temp.revisiones(previa));
    RAISE EXCEPTION 'No se ejecutó el disparador de prueba';
  EXCEPTION WHEN SQLSTATE 'P9001' THEN NULL;
  END;
  ASSERT (SELECT precio_unitario FROM public.productos WHERE id = producto_a) = 250;
  ASSERT NOT EXISTS (SELECT FROM public.productos WHERE tenant_id = tenant AND codigo = 'NUEVO');

  lote := '[{"codigoProveedor":"PN001","compra":10},{"codigo":"0002","codigoProveedor":"PN002","compra":5},{"codigo":"NUEVO","nombre":"Escobilla"}]';
  previa := public.rpc_importar_catalogo_productos(proveedor_a, lote, 'USD', 1660, NULL, NULL);
  ASSERT previa->'filas'->0->'compra' = '[70,16600]'::jsonb;
  ASSERT (SELECT costo_referencia FROM public.productos_proveedores WHERE producto_id = producto_a AND proveedor_id = proveedor_a) = 70;
  UPDATE public.productos_proveedores SET costo_referencia = 75 WHERE producto_id = producto_a AND proveedor_id = proveedor_a;
  BEGIN
    PERFORM public.rpc_importar_catalogo_productos(proveedor_a, lote, 'USD', 1660, clave, pg_temp.revisiones(previa));
    RAISE EXCEPTION 'Se aceptó una revisión desactualizada';
  EXCEPTION WHEN serialization_failure THEN NULL;
  END;
  ASSERT NOT EXISTS (SELECT FROM public.productos WHERE tenant_id = tenant AND codigo = 'NUEVO');

  previa := public.rpc_importar_catalogo_productos(proveedor_a, lote, 'USD', 1660, NULL, NULL);
  revision := pg_temp.revisiones(previa);
  resultado := public.rpc_importar_catalogo_productos(proveedor_a, lote, 'USD', 1660, clave, revision);
  ASSERT resultado = public.rpc_importar_catalogo_productos(proveedor_a, lote, 'USD', 1660, clave, revision);
  ASSERT resultado->'ventaCero' = '["NUEVO"]'::jsonb AND resultado->>'vinculos' = '2';
  BEGIN
    PERFORM public.rpc_importar_catalogo_productos(proveedor_a, lote, 'USD', 1500, clave, revision);
    RAISE EXCEPTION 'Se reutilizó la clave para otro lote';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  ASSERT (SELECT costo_unitario FROM public.productos WHERE tenant_id = tenant AND codigo = 'NUEVO') = 0;
  ASSERT NOT EXISTS (SELECT FROM public.productos_proveedores WHERE proveedor_id = proveedor_a AND producto_id = producto_b AND es_predeterminado);
  ASSERT (SELECT es_predeterminado FROM public.productos_proveedores WHERE proveedor_id = proveedor_a AND producto_id = producto_a);
  ASSERT (SELECT costo_referencia FROM public.productos_proveedores WHERE proveedor_id = proveedor_b AND producto_id = producto_a) = 12;

  PERFORM set_config('app.catalogo_prueba_fallar_copia', 'on', true);
  BEGIN
    PERFORM public.rpc_copiar_costos_catalogo(proveedor_a, clave, resultado->'costos');
    RAISE EXCEPTION 'No se ejecutó el disparador de prueba en la segunda copia';
  EXCEPTION WHEN SQLSTATE 'P9002' THEN NULL;
  END;
  PERFORM set_config('app.catalogo_prueba_fallar_copia', 'off', true);
  ASSERT (SELECT costo_unitario FROM public.productos WHERE id = producto_a) = 0;
  ASSERT (SELECT costo_unitario FROM public.productos WHERE id = producto_b) = 80;
  ASSERT (SELECT costo_referencia FROM public.productos_proveedores WHERE producto_id = producto_a AND proveedor_id = proveedor_a) = 16600;

  SELECT jsonb_agg(costo) INTO lote FROM jsonb_array_elements(resultado->'costos') AS costos(costo) WHERE costo->>'codigo' = '0002';
  ASSERT public.rpc_copiar_costos_catalogo(proveedor_a, clave, lote)->>'actualizados' = '1';
  ASSERT (SELECT costo_unitario FROM public.productos WHERE id = producto_b) = 8300;
  ASSERT (SELECT precio_unitario FROM public.productos WHERE id = producto_b) = 200;
  ASSERT (SELECT to_jsonb(s) FROM public.stocks s WHERE s.producto_id = producto_a) = stock_antes;
  ASSERT (SELECT count(*) FROM public.stocks WHERE tenant_id = tenant) = 1;

  compra := public.rpc_preparar_producto_compra(taller, proveedor_a, producto_a);
  ASSERT compra->>'stockId' = stock_antes->>'id' AND (compra->>'costoReferencia')::numeric = 16600;
  ASSERT (compra->>'costoUnitario')::numeric = 0;

  -- Las filas con error se omiten y el resto del lote se guarda.
  lote := '[{"codigo":"0003","venta":310},{"codigo":"0002","venta":-1},{"codigo":"OMITIDO"}]';
  previa := public.rpc_importar_catalogo_productos(NULL, lote, 'ARS', NULL, NULL, NULL);
  ASSERT (SELECT count(*) FROM jsonb_array_elements(previa->'filas') AS filas(fila) WHERE fila ? 'error') = 2;
  resultado := public.rpc_importar_catalogo_productos(NULL, lote, 'ARS', NULL, gen_random_uuid(), pg_temp.revisiones(previa));
  ASSERT resultado->>'altas' = '0' AND resultado->>'cambios' = '1' AND resultado->>'sinCambios' = '0';
  ASSERT (SELECT precio_unitario FROM public.productos WHERE id = producto_c) = 310;
  ASSERT (SELECT precio_unitario FROM public.productos WHERE id = producto_b) = 200;
  ASSERT NOT EXISTS (SELECT FROM public.productos WHERE tenant_id = tenant AND codigo = 'OMITIDO');

  BEGIN
    SELECT jsonb_agg(jsonb_build_object('codigo', 'LIMITE-' || i)) INTO lote FROM generate_series(1, 12001) AS i;
    PERFORM public.rpc_importar_catalogo_productos(NULL, lote, 'ARS', NULL, gen_random_uuid(), '{}'::jsonb);
    RAISE EXCEPTION 'Se aceptó un lote por encima del límite';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END;
$$;

RESET ROLE;
UPDATE public.role_permissions SET granted = false WHERE role = 'admin' AND permission = 'productos:edit';
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  proveedor uuid := '41f77daa-c362-44b3-8915-3c7a79aa6704';
  lote jsonb := '[{"codigo":"0001","compra":5,"venta":999}]';
  previa jsonb;
  resultado jsonb;
BEGIN
  previa := public.rpc_importar_catalogo_productos(proveedor, lote, 'ARS', NULL, NULL, NULL);
  ASSERT previa->'filas'->0->>'error' = 'Se requiere permiso para editar productos.';
  ASSERT previa->>'puedeCopiar' = 'false';
  -- La fila sin permiso ya figuraba con error en la revisión: se omite sin escribir nada.
  resultado := public.rpc_importar_catalogo_productos(proveedor, lote, 'ARS', NULL, gen_random_uuid(), pg_temp.revisiones(previa));
  ASSERT resultado->>'altas' = '0' AND resultado->>'cambios' = '0' AND resultado->>'vinculos' = '0' AND resultado->>'sinCambios' = '0';
  -- Una fila revisada como válida que perdió el permiso antes de confirmar exige una nueva revisión.
  BEGIN
    PERFORM public.rpc_importar_catalogo_productos(proveedor, lote, 'ARS', NULL, gen_random_uuid(), '{"0":"revisada-antes-de-perder-el-permiso"}'::jsonb);
    RAISE EXCEPTION 'Se confirmó un lote que requería otro permiso';
  EXCEPTION WHEN serialization_failure THEN NULL;
  END;
  ASSERT (SELECT costo_referencia FROM public.productos_proveedores WHERE proveedor_id = proveedor AND codigo_proveedor = 'PN001') = 16600;
END;
$$;

ROLLBACK;
