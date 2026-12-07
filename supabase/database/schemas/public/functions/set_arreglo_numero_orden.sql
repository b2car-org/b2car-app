CREATE FUNCTION public.set_arreglo_numero_orden()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
  v_numero_inicial integer := 1;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tenant_id IS NULL THEN
      NEW.tenant_id := public.current_tenant_id();
    END IF;

    IF NEW.tenant_id IS NULL THEN
      RAISE EXCEPTION 'tenant_id es requerido para generar numero_orden';
    END IF;

    IF NEW.numero_orden IS NULL THEN
      IF NEW.taller_id IS NOT NULL THEN
        PERFORM pg_advisory_xact_lock(hashtextextended('arreglos_numero_orden_taller_' || NEW.taller_id::text, 0));

        SELECT coalesce(t.arreglos_numero_orden_inicial, 1)
          INTO v_numero_inicial
          FROM public.talleres t
         WHERE t.id = NEW.taller_id;

        v_numero_inicial := greatest(coalesce(v_numero_inicial, 1), 1);

        SELECT greatest(coalesce(max(numero_orden), 0) + 1, v_numero_inicial)
          INTO NEW.numero_orden
          FROM public.arreglos
         WHERE taller_id = NEW.taller_id;
      ELSE
        PERFORM pg_advisory_xact_lock(hashtextextended('arreglos_numero_orden_tenant_' || NEW.tenant_id::text, 0));

        SELECT coalesce(max(numero_orden), 0) + 1
          INTO NEW.numero_orden
          FROM public.arreglos
         WHERE tenant_id = NEW.tenant_id
           AND taller_id IS NULL;
      END IF;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.numero_orden IS NULL THEN
      NEW.numero_orden := OLD.numero_orden;
    END IF;

    IF OLD.numero_orden IS NOT NULL AND NEW.numero_orden IS DISTINCT FROM OLD.numero_orden THEN
      RAISE EXCEPTION 'No se permite modificar el numero_orden de un arreglo';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

GRANT ALL ON FUNCTION public.set_arreglo_numero_orden() TO anon;

GRANT ALL ON FUNCTION public.set_arreglo_numero_orden() TO authenticated;

GRANT ALL ON FUNCTION public.set_arreglo_numero_orden() TO service_role;