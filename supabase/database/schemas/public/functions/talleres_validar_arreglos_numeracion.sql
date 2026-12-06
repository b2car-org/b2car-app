CREATE FUNCTION public.talleres_validar_arreglos_numeracion()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
DECLARE
  v_max_numero integer;
BEGIN
  IF NEW.arreglos_numero_orden_inicial IS NULL OR NEW.arreglos_numero_orden_inicial < 1 THEN
    RAISE EXCEPTION 'El número de orden inicial debe ser un entero mayor o igual a 1'
      USING ERRCODE = '22023';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.arreglos_numero_orden_inicial IS DISTINCT FROM OLD.arreglos_numero_orden_inicial THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('arreglos_numero_orden_taller_' || NEW.id::text, 0)
    );

    SELECT max(a.numero_orden)
      INTO v_max_numero
      FROM public.arreglos a
     WHERE a.taller_id = NEW.id;

    IF v_max_numero IS NOT NULL AND NEW.arreglos_numero_orden_inicial <= v_max_numero THEN
      RAISE EXCEPTION 'El número de orden inicial debe ser mayor al último arreglo generado en este taller (#%)', v_max_numero
        USING ERRCODE = '22023';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.talleres_validar_arreglos_numeracion() FROM PUBLIC;
