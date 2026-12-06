-- Configura el número de orden inicial de arreglos por taller (en public.talleres)
-- y actualiza la numeración y unicidad de public.arreglos para que sea independiente por taller.

ALTER TABLE public.talleres
  ADD COLUMN IF NOT EXISTS arreglos_numero_orden_inicial integer NOT NULL DEFAULT 1;

COMMENT ON COLUMN public.talleres.arreglos_numero_orden_inicial
  IS 'Número de orden inicial para los arreglos del taller (mínimo 1).';

ALTER TABLE public.talleres
  DROP CONSTRAINT IF EXISTS talleres_arreglos_numero_orden_inicial_check;

ALTER TABLE public.talleres
  ADD CONSTRAINT talleres_arreglos_numero_orden_inicial_check
  CHECK (arreglos_numero_orden_inicial >= 1);

-- Reemplazar restricción UNIQUE (tenant_id, numero_orden) por unicidad por taller
ALTER TABLE public.arreglos
  DROP CONSTRAINT IF EXISTS uq_arreglos_tenant_numero_orden;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_arreglos_taller_numero_orden'
      AND conrelid = 'public.arreglos'::regclass
  ) THEN
    ALTER TABLE public.arreglos
      ADD CONSTRAINT uq_arreglos_taller_numero_orden UNIQUE (taller_id, numero_orden);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_arreglos_tenant_sin_taller_numero_orden
  ON public.arreglos (tenant_id, numero_orden)
  WHERE taller_id IS NULL;

-- Actualizar trigger de generación de numero_orden para usar el taller
CREATE OR REPLACE FUNCTION public.set_arreglo_numero_orden()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

-- Trigger en public.talleres para impedir retroceder por debajo del último arreglo del taller
CREATE OR REPLACE FUNCTION public.talleres_validar_arreglos_numeracion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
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
$$;

REVOKE ALL ON FUNCTION public.talleres_validar_arreglos_numeracion() FROM PUBLIC;

DROP TRIGGER IF EXISTS talleres_validar_arreglos_numeracion ON public.talleres;
CREATE TRIGGER talleres_validar_arreglos_numeracion
  BEFORE INSERT OR UPDATE OF arreglos_numero_orden_inicial ON public.talleres
  FOR EACH ROW
  EXECUTE FUNCTION public.talleres_validar_arreglos_numeracion();
