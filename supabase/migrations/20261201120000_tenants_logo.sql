-- Logo del negocio (tenant): se configura en Configuración > Taller y reemplaza el nombre
-- en el menú lateral, el comprobante de arreglo y la factura electrónica ARCA.

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS logo_path text;

COMMENT ON COLUMN public.tenants.logo_path IS 'Ruta del objeto en el bucket tenant-logos; NULL cuando el tenant no tiene logo.';

ALTER TABLE public.tenants
  DROP CONSTRAINT IF EXISTS tenants_logo_path_valido;

ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_logo_path_valido
  CHECK (logo_path IS NULL OR (logo_path <> '' AND char_length(logo_path) <= 500));

-- Permite a los usuarios autenticados consultar los datos de su propio tenant (incluyendo logo_path).
DROP POLICY IF EXISTS "tenants_member_select" ON public.tenants;
CREATE POLICY "tenants_member_select"
  ON public.tenants
  FOR SELECT
  TO authenticated
  USING (id = (SELECT public.current_tenant_id()));

-- RPC segura para actualizar únicamente logo_path del tenant actual sin abrir UPDATE general sobre public.tenants.
CREATE OR REPLACE FUNCTION public.actualizar_tenant_logo_path(p_logo_path text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant_id uuid := public.current_tenant_id();
  v_normalized text := NULLIF(btrim(p_logo_path), '');
BEGIN
  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant no autenticado' USING ERRCODE = '42501';
  END IF;

  IF NOT public._b2c179_tiene_permiso('configuracion:taller:view') THEN
    RAISE EXCEPTION 'No tenés permisos para modificar el logo del negocio' USING ERRCODE = '42501';
  END IF;

  IF v_normalized IS NOT NULL AND (char_length(v_normalized) > 500 OR split_part(v_normalized, '/', 1) <> v_tenant_id::text) THEN
    RAISE EXCEPTION 'Ruta de logo inválida' USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenants
  SET logo_path = v_normalized,
      updated_at = now()
  WHERE id = v_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tenant no encontrado' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_normalized;
END;
$$;

REVOKE ALL ON FUNCTION public.actualizar_tenant_logo_path(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.actualizar_tenant_logo_path(text) TO authenticated;

-- Bucket privado para logos de negocio (PNG y JPEG hasta 2 MiB).
INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'tenant-logos',
  'tenant-logos',
  false,
  2097152,
  ARRAY['image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg'];

-- Lectura: cualquier usuario autenticado dentro de su propio tenant (sidenav y comprobantes).
DROP POLICY IF EXISTS "tenant_logos_tenant_select" ON storage.objects;
CREATE POLICY "tenant_logos_tenant_select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'tenant-logos'
    AND split_part(name, '/', 1) = (SELECT public.current_tenant_id())::text
  );

-- Escritura / reemplazo / borrado: usuarios con permiso de configuración dentro de su tenant.
DROP POLICY IF EXISTS "tenant_logos_tenant_insert" ON storage.objects;
CREATE POLICY "tenant_logos_tenant_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'tenant-logos'
    AND split_part(name, '/', 1) = (SELECT public.current_tenant_id())::text
    AND (SELECT public._b2c179_tiene_permiso('configuracion:taller:view'))
  );

DROP POLICY IF EXISTS "tenant_logos_tenant_update" ON storage.objects;
CREATE POLICY "tenant_logos_tenant_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'tenant-logos'
    AND split_part(name, '/', 1) = (SELECT public.current_tenant_id())::text
    AND (SELECT public._b2c179_tiene_permiso('configuracion:taller:view'))
  )
  WITH CHECK (
    bucket_id = 'tenant-logos'
    AND split_part(name, '/', 1) = (SELECT public.current_tenant_id())::text
    AND (SELECT public._b2c179_tiene_permiso('configuracion:taller:view'))
  );

DROP POLICY IF EXISTS "tenant_logos_tenant_delete" ON storage.objects;
CREATE POLICY "tenant_logos_tenant_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'tenant-logos'
    AND split_part(name, '/', 1) = (SELECT public.current_tenant_id())::text
    AND (SELECT public._b2c179_tiene_permiso('configuracion:taller:view'))
  );
