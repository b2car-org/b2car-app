-- Listado unificado y paginado de clientes con filtros genéricos (búsqueda, tipo y saldo).
-- Evita el límite de 1000 filas de PostgREST y el chunking de IDs en Node.

CREATE INDEX IF NOT EXISTS idx_clientes_tenant_fecha_id
  ON public.clientes (tenant_id, fecha_creacion DESC, id DESC);

CREATE OR REPLACE FUNCTION public.rpc_clientes_listar(
  p_search text DEFAULT NULL,
  p_tipo   text DEFAULT NULL,
  p_saldo  text DEFAULT NULL,
  p_limit  integer DEFAULT 50
)
RETURNS TABLE (
  id              uuid,
  tipo_cliente    public.tipo_cliente,
  fecha_creacion  timestamptz,
  nombre          text,
  apellido        text,
  codigo_pais     text,
  telefono        text,
  email           text,
  direccion       text,
  dni_cuil        text,
  cuit            text,
  saldo_cuenta    numeric,
  vehiculos_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_tenant_id      uuid := (SELECT public.current_tenant_id());
  v_search_term    text := NULLIF(BTRIM(p_search), '');
  v_search_pattern text;
  v_tipo_filter    text := NULLIF(LOWER(BTRIM(p_tipo)), '');
  v_saldo_filter   text := NULLIF(UPPER(BTRIM(p_saldo)), '');
  v_limit_sentinel integer := GREATEST(COALESCE(p_limit, 50), 1) + 1;
BEGIN
  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'JWT sin tenant_id' USING ERRCODE = '28000';
  END IF;

  IF v_search_term IS NOT NULL THEN
    v_search_pattern := '%' || REPLACE(REPLACE(REPLACE(v_search_term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;

  IF v_saldo_filter IS NULL THEN
    RETURN QUERY
    WITH top_clientes AS (
      SELECT
        c.id,
        c.tipo_cliente,
        c.fecha_creacion,
        CASE
          WHEN c.tipo_cliente = 'particular'::public.tipo_cliente THEN p.nombre::text
          ELSE e.nombre
        END AS nombre,
        p.apellido::text AS apellido,
        COALESCE(p.codigo_pais, e.codigo_pais, '') AS codigo_pais,
        COALESCE(p.telefono, e.telefono, '') AS telefono,
        COALESCE(p.email, e.email, '') AS email,
        COALESCE(p.direccion, e.direccion, '') AS direccion,
        p.dni_cuil AS dni_cuil,
        e.cuit AS cuit
      FROM public.clientes c
      LEFT JOIN public.particulares p ON p.id = c.id AND c.tipo_cliente = 'particular'::public.tipo_cliente
      LEFT JOIN public.empresas e ON e.id = c.id AND c.tipo_cliente = 'empresa'::public.tipo_cliente
      WHERE c.tenant_id = v_tenant_id
        AND (v_tipo_filter IS NULL OR c.tipo_cliente::text = v_tipo_filter)
        AND (
          v_search_pattern IS NULL
          OR (
            c.tipo_cliente = 'particular'::public.tipo_cliente
            AND (
              p.nombre ILIKE v_search_pattern ESCAPE '\'
              OR p.apellido ILIKE v_search_pattern ESCAPE '\'
              OR (COALESCE(p.nombre, '') || ' ' || COALESCE(p.apellido, '')) ILIKE v_search_pattern ESCAPE '\'
              OR p.email ILIKE v_search_pattern ESCAPE '\'
              OR p.telefono ILIKE v_search_pattern ESCAPE '\'
              OR p.direccion ILIKE v_search_pattern ESCAPE '\'
              OR p.dni_cuil ILIKE v_search_pattern ESCAPE '\'
            )
          )
          OR (
            c.tipo_cliente = 'empresa'::public.tipo_cliente
            AND (
              e.nombre ILIKE v_search_pattern ESCAPE '\'
              OR e.email ILIKE v_search_pattern ESCAPE '\'
              OR e.telefono ILIKE v_search_pattern ESCAPE '\'
              OR e.direccion ILIKE v_search_pattern ESCAPE '\'
              OR e.cuit ILIKE v_search_pattern ESCAPE '\'
            )
          )
        )
      ORDER BY c.fecha_creacion DESC NULLS LAST, c.id DESC
      LIMIT v_limit_sentinel
    ),
    saldos AS (
      SELECT s.cliente_id, s.saldo
      FROM public.rpc_clientes_saldos(ARRAY(SELECT tc.id FROM top_clientes tc)) s
    ),
    vehiculos_counts AS (
      SELECT v.cliente_id, COUNT(*)::bigint AS cnt
      FROM public.vehiculos v
      WHERE v.tenant_id = v_tenant_id
        AND v.cliente_id IN (SELECT tc.id FROM top_clientes tc)
      GROUP BY v.cliente_id
    )
    SELECT
      tc.id,
      tc.tipo_cliente,
      tc.fecha_creacion,
      tc.nombre,
      tc.apellido,
      tc.codigo_pais,
      tc.telefono,
      tc.email,
      tc.direccion,
      tc.dni_cuil,
      tc.cuit,
      COALESCE(s.saldo, 0)::numeric AS saldo_cuenta,
      COALESCE(vc.cnt, 0)::bigint AS vehiculos_count
    FROM top_clientes tc
    LEFT JOIN saldos s ON s.cliente_id = tc.id
    LEFT JOIN vehiculos_counts vc ON vc.cliente_id = tc.id
    ORDER BY tc.fecha_creacion DESC NULLS LAST, tc.id DESC;
  ELSE
    RETURN QUERY
    WITH filtered_clientes AS (
      SELECT
        c.id,
        c.tipo_cliente,
        c.fecha_creacion,
        CASE
          WHEN c.tipo_cliente = 'particular'::public.tipo_cliente THEN p.nombre::text
          ELSE e.nombre
        END AS nombre,
        p.apellido::text AS apellido,
        COALESCE(p.codigo_pais, e.codigo_pais, '') AS codigo_pais,
        COALESCE(p.telefono, e.telefono, '') AS telefono,
        COALESCE(p.email, e.email, '') AS email,
        COALESCE(p.direccion, e.direccion, '') AS direccion,
        p.dni_cuil AS dni_cuil,
        e.cuit AS cuit
      FROM public.clientes c
      LEFT JOIN public.particulares p ON p.id = c.id AND c.tipo_cliente = 'particular'::public.tipo_cliente
      LEFT JOIN public.empresas e ON e.id = c.id AND c.tipo_cliente = 'empresa'::public.tipo_cliente
      WHERE c.tenant_id = v_tenant_id
        AND (v_tipo_filter IS NULL OR c.tipo_cliente::text = v_tipo_filter)
        AND (
          v_search_pattern IS NULL
          OR (
            c.tipo_cliente = 'particular'::public.tipo_cliente
            AND (
              p.nombre ILIKE v_search_pattern ESCAPE '\'
              OR p.apellido ILIKE v_search_pattern ESCAPE '\'
              OR (COALESCE(p.nombre, '') || ' ' || COALESCE(p.apellido, '')) ILIKE v_search_pattern ESCAPE '\'
              OR p.email ILIKE v_search_pattern ESCAPE '\'
              OR p.telefono ILIKE v_search_pattern ESCAPE '\'
              OR p.direccion ILIKE v_search_pattern ESCAPE '\'
              OR p.dni_cuil ILIKE v_search_pattern ESCAPE '\'
            )
          )
          OR (
            c.tipo_cliente = 'empresa'::public.tipo_cliente
            AND (
              e.nombre ILIKE v_search_pattern ESCAPE '\'
              OR e.email ILIKE v_search_pattern ESCAPE '\'
              OR e.telefono ILIKE v_search_pattern ESCAPE '\'
              OR e.direccion ILIKE v_search_pattern ESCAPE '\'
              OR e.cuit ILIKE v_search_pattern ESCAPE '\'
            )
          )
        )
    ),
    saldos AS (
      SELECT s.cliente_id, s.saldo
      FROM public.rpc_clientes_saldos(
        CASE
          WHEN v_search_pattern IS NOT NULL OR v_tipo_filter IS NOT NULL
            THEN ARRAY(SELECT fc.id FROM filtered_clientes fc)
          ELSE NULL
        END
      ) s
    ),
    top_clientes AS (
      SELECT
        fc.*,
        COALESCE(s.saldo, 0)::numeric AS saldo_cuenta
      FROM filtered_clientes fc
      LEFT JOIN saldos s ON s.cliente_id = fc.id
      WHERE (v_saldo_filter = 'PENDIENTE' AND COALESCE(s.saldo, 0) > 0)
         OR (v_saldo_filter = 'AL_DIA' AND COALESCE(s.saldo, 0) = 0)
         OR (v_saldo_filter = 'A_FAVOR' AND COALESCE(s.saldo, 0) < 0)
      ORDER BY fc.fecha_creacion DESC NULLS LAST, fc.id DESC
      LIMIT v_limit_sentinel
    ),
    vehiculos_counts AS (
      SELECT v.cliente_id, COUNT(*)::bigint AS cnt
      FROM public.vehiculos v
      WHERE v.tenant_id = v_tenant_id
        AND v.cliente_id IN (SELECT tc.id FROM top_clientes tc)
      GROUP BY v.cliente_id
    )
    SELECT
      tc.id,
      tc.tipo_cliente,
      tc.fecha_creacion,
      tc.nombre,
      tc.apellido,
      tc.codigo_pais,
      tc.telefono,
      tc.email,
      tc.direccion,
      tc.dni_cuil,
      tc.cuit,
      tc.saldo_cuenta,
      COALESCE(vc.cnt, 0)::bigint AS vehiculos_count
    FROM top_clientes tc
    LEFT JOIN vehiculos_counts vc ON vc.cliente_id = tc.id
    ORDER BY tc.fecha_creacion DESC NULLS LAST, tc.id DESC;
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.rpc_clientes_listar(text, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_clientes_listar(text, text, text, integer) TO authenticated, service_role, postgres;
