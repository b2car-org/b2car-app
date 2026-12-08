-- Paginación server-side y métricas de estado de stock para productos y stocks.
-- Evita el límite de 1000 filas de PostgREST y calcula totales exactos en base de datos.

CREATE INDEX IF NOT EXISTS productos_tenant_nombre_idx
  ON public.productos (tenant_id, nombre, id);

CREATE INDEX IF NOT EXISTS stocks_tenant_taller_updated_idx
  ON public.stocks (tenant_id, taller_id, updated_at DESC, id DESC);

CREATE OR REPLACE FUNCTION public.rpc_listar_productos_paginados (
  p_search       text    DEFAULT NULL,
  p_categorias   text[]  DEFAULT NULL,
  p_taller_id    uuid    DEFAULT NULL,
  p_estado       text    DEFAULT NULL,
  p_visibilidad  text    DEFAULT 'todos',
  p_proveedor_id uuid    DEFAULT NULL,
  p_page         integer DEFAULT 1,
  p_page_size    integer DEFAULT 50
)
  RETURNS jsonb
  LANGUAGE sql
  STABLE
  SET search_path TO ''
AS $function$
  WITH params AS (
    SELECT
      (SELECT public.current_tenant_id()) AS tenant_id,
      NULLIF(BTRIM(p_search), '') AS search_term,
      '%' || REPLACE(REPLACE(REPLACE(COALESCE(NULLIF(BTRIM(p_search), ''), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%' AS search_pattern,
      NULLIF(BTRIM(p_estado), '') AS estado_filter,
      COALESCE(NULLIF(BTRIM(p_visibilidad), ''), 'todos') AS visibilidad_filter,
      LEAST(GREATEST(COALESCE(p_page_size, 50), 1), 200) AS page_size,
      GREATEST(COALESCE(p_page, 1), 1) AS page_num
  ),
  base_productos AS (
    SELECT
      p.id,
      p.tenant_id,
      p.codigo,
      p.nombre,
      p.marca,
      p.modelo,
      p.descripcion,
      p.precio_unitario,
      p.costo_unitario,
      p.iva_alicuota_id,
      p.categorias,
      p.show_in_stock,
      p.created_at,
      p.updated_at,
      COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', s.id,
              'tenant_id', s.tenant_id,
              'taller_id', s.taller_id,
              'producto_id', s.producto_id,
              'cantidad', s.cantidad,
              'cantidad_reservada', s.cantidad_reservada,
              'cantidad_pendiente', s.cantidad_pendiente,
              'cantidad_disponible', s.cantidad_disponible,
              'stock_minimo', s.stock_minimo,
              'stock_maximo', s.stock_maximo,
              'ubicacion', s.ubicacion,
              'created_at', s.created_at,
              'updated_at', s.updated_at
            )
            ORDER BY s.taller_id ASC, s.id ASC
          )
          FROM public.stocks s
          WHERE s.producto_id = p.id
            AND s.tenant_id = p.tenant_id
        ),
        '[]'::jsonb
      ) AS stocks_json,
      COALESCE(
        (
          SELECT MIN(
            CASE
              WHEN (
                COALESCE(s.cantidad_disponible, s.cantidad - COALESCE(s.cantidad_reservada, 0))
                - COALESCE(s.cantidad_reservada, 0)
                + COALESCE(s.cantidad_pendiente, 0)
              ) <= 0 THEN 0
              WHEN (
                COALESCE(s.cantidad_disponible, s.cantidad - COALESCE(s.cantidad_reservada, 0))
                - COALESCE(s.cantidad_reservada, 0)
                + COALESCE(s.cantidad_pendiente, 0)
              ) < s.stock_minimo THEN 1
              WHEN s.stock_maximo > 0 AND (
                COALESCE(s.cantidad_disponible, s.cantidad - COALESCE(s.cantidad_reservada, 0))
                - COALESCE(s.cantidad_reservada, 0)
                + COALESCE(s.cantidad_pendiente, 0)
              ) > s.stock_maximo THEN 2
              ELSE 3
            END
          )
          FROM public.stocks s
          WHERE s.producto_id = p.id
            AND s.tenant_id = p.tenant_id
            AND (p_taller_id IS NULL OR s.taller_id = p_taller_id)
        ),
        0
      ) AS worst_rank
    FROM public.productos p
    CROSS JOIN params
    WHERE p.tenant_id = params.tenant_id
      AND (
        params.visibilidad_filter = 'todos'
        OR (params.visibilidad_filter = 'inventario' AND p.show_in_stock = true)
        OR (params.visibilidad_filter = 'esporadico' AND p.show_in_stock = false)
      )
      AND (
        p_taller_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.stocks s
          WHERE s.producto_id = p.id
            AND s.tenant_id = p.tenant_id
            AND s.taller_id = p_taller_id
        )
      )
      AND (
        params.search_term IS NULL
        OR p.nombre ILIKE params.search_pattern ESCAPE '\'
        OR p.codigo ILIKE params.search_pattern ESCAPE '\'
      )
      AND (
        COALESCE(cardinality(p_categorias), 0) = 0
        OR p.categorias && p_categorias
      )
      AND (
        p_proveedor_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.productos_proveedores pp
          WHERE pp.producto_id = p.id
            AND pp.tenant_id = p.tenant_id
            AND pp.proveedor_id = p_proveedor_id
        )
      )
  ),
  stats_agg AS (
    SELECT
      COUNT(*)::bigint AS total,
      COUNT(*) FILTER (WHERE worst_rank = 0)::bigint AS criticos,
      COUNT(*) FILTER (WHERE worst_rank = 1)::bigint AS bajos,
      COUNT(*) FILTER (WHERE worst_rank = 2)::bigint AS altos,
      COUNT(*) FILTER (WHERE worst_rank = 3)::bigint AS normales
    FROM base_productos
  ),
  filtered_productos AS (
    SELECT fp.*
    FROM base_productos fp
    CROSS JOIN params
    WHERE params.estado_filter IS NULL
       OR (params.estado_filter = 'critico' AND fp.worst_rank = 0)
       OR (params.estado_filter = 'bajo' AND fp.worst_rank = 1)
       OR (params.estado_filter = 'alto' AND fp.worst_rank = 2)
       OR (params.estado_filter = 'normal' AND fp.worst_rank = 3)
  ),
  filtered_count AS (
    SELECT COUNT(*)::bigint AS total FROM filtered_productos
  ),
  paged_productos AS (
    SELECT fp.*
    FROM filtered_productos fp
    CROSS JOIN params
    ORDER BY fp.nombre ASC, fp.id ASC
    LIMIT (SELECT page_size FROM params)
    OFFSET ((SELECT page_num - 1 FROM params) * (SELECT page_size FROM params))
  )
  SELECT jsonb_build_object(
    'items', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', pp.id,
            'tenant_id', pp.tenant_id,
            'codigo', pp.codigo,
            'nombre', pp.nombre,
            'marca', pp.marca,
            'modelo', pp.modelo,
            'descripcion', pp.descripcion,
            'precio_unitario', pp.precio_unitario,
            'costo_unitario', pp.costo_unitario,
            'iva_alicuota_id', pp.iva_alicuota_id,
            'categorias', pp.categorias,
            'show_in_stock', pp.show_in_stock,
            'created_at', pp.created_at,
            'updated_at', pp.updated_at,
            'stocks', pp.stocks_json,
            'talleresConStock', jsonb_array_length(pp.stocks_json)
          )
          ORDER BY pp.nombre ASC, pp.id ASC
        )
        FROM paged_productos pp
      ),
      '[]'::jsonb
    ),
    'total', (SELECT total FROM filtered_count),
    'stats', (
      SELECT jsonb_build_object(
        'total', sa.total,
        'criticos', sa.criticos,
        'bajos', sa.bajos,
        'altos', sa.altos,
        'normales', sa.normales
      )
      FROM stats_agg sa
    )
  );
$function$;

REVOKE ALL ON FUNCTION public.rpc_listar_productos_paginados(text, text[], uuid, text, text, uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_listar_productos_paginados(text, text[], uuid, text, text, uuid, integer, integer) TO authenticated, service_role;
