-- Ejecutar con psql -v ON_ERROR_STOP=1 contra una base local migrada.
BEGIN;

DO $test$
DECLARE
  v_tenant uuid := gen_random_uuid();
  v_cliente uuid := gen_random_uuid();
  v_vehiculo uuid := gen_random_uuid();
  v_arreglo uuid;
  v_estado_factura text;
BEGIN
  PERFORM set_config('request.jwt.claims', jsonb_build_object('role', 'service_role', 'tenant_id', v_tenant)::text, true);
  INSERT INTO public.tenants (id, nombre) VALUES (v_tenant, 'Test estado arreglo facturado');
  INSERT INTO public.clientes (id, tenant_id) VALUES (v_cliente, v_tenant);
  INSERT INTO public.vehiculos (id, cliente_id, tenant_id, patente, marca, modelo)
    VALUES (v_vehiculo, v_cliente, v_tenant, 'TEST-' || left(v_vehiculo::text, 8), 'Test', 'Test');

  FOREACH v_estado_factura IN ARRAY ARRAY['AUTORIZADA', 'ENVIANDO', 'INCIERTA'] LOOP
    INSERT INTO public.arreglos (tenant_id, vehiculo_id, estado, kilometraje_leido)
      VALUES (v_tenant, v_vehiculo, 'TERMINADO', 50000) RETURNING id INTO v_arreglo;
    INSERT INTO public.facturas_electronicas (
      tenant_id, arreglo_id, idempotency_key, estado, ambiente,
      emisor_snapshot, receptor_snapshot, concepto, fecha_comprobante, total, punto_venta
    ) VALUES (
      v_tenant, v_arreglo, gen_random_uuid(), v_estado_factura, 'HOMOLOGACION',
      '{}'::jsonb, '{}'::jsonb, 2, current_date, 1000, 1
    );

    SET LOCAL ROLE authenticated;
    PERFORM set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'tenant_id', v_tenant)::text, true);

    UPDATE public.arreglos SET estado = 'EN_PROGRESO', kilometraje_leido = 51000 WHERE id = v_arreglo;
    ASSERT EXISTS (
      SELECT 1 FROM public.arreglos WHERE id = v_arreglo AND estado = 'EN_PROGRESO' AND kilometraje_leido = 51000
    ), format('No se guardaron el estado y el kilometraje con factura %s', v_estado_factura);

    BEGIN
      UPDATE public.arreglos SET fecha = fecha + interval '1 day' WHERE id = v_arreglo;
      RAISE EXCEPTION 'El arreglo permitió editar la fecha con factura %', v_estado_factura;
    EXCEPTION WHEN SQLSTATE '55001' THEN NULL;
    END;

    BEGIN
      DELETE FROM public.arreglos WHERE id = v_arreglo;
      RAISE EXCEPTION 'Se pudo eliminar el arreglo con factura %', v_estado_factura;
    EXCEPTION WHEN SQLSTATE '55001' THEN NULL;
    END;

    RESET ROLE;
    PERFORM set_config('request.jwt.claims', jsonb_build_object('role', 'service_role', 'tenant_id', v_tenant)::text, true);
  END LOOP;
END;
$test$;

ROLLBACK;
