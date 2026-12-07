import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

type CatalogoGeneralRow = {
  codigo: string; nombre: string; marca: string | null; modelo: string | null; descripcion: string | null;
  categorias: string[]; costo_unitario: number; precio_unitario: number;
};
type CatalogoProveedorRow = {
  codigo_proveedor: string | null; costo_referencia: number; producto: { codigo: string; nombre: string };
};
type Resultado<T> = { data: T | null; error: PostgrestError | null };

async function recorrerCatalogo<T extends { id: string }>(
  cargar: (desde: string | undefined) => PromiseLike<Resultado<T[]>>,
): Promise<Resultado<T[]>> {
  const filas: T[] = [];
  let desde: string | undefined;
  for (;;) {
    const { data, error } = await cargar(desde);
    if (error) return { data: null, error };
    if (!data?.length) return { data: filas, error: null };
    filas.push(...data);
    desde = data.at(-1)!.id;
  }
}

export const catalogoRepository = {
  general(supabase: SupabaseClient) {
    return recorrerCatalogo((desde) => {
      const query = supabase.from("productos")
        .select("id,codigo,nombre,marca,modelo,descripcion,categorias,costo_unitario,precio_unitario").order("id").limit(1000);
      return (desde ? query.gt("id", desde) : query).returns<(CatalogoGeneralRow & {id: string})[]>();
    });
  },
  async proveedor(supabase: SupabaseClient, id: string) {
    const { error } = await supabase.from("proveedores").select("id").eq("id", id).single();
    if (error) return { data: null, error };
    return recorrerCatalogo((desde) => {
      const query = supabase.from("productos_proveedores")
        .select("id,codigo_proveedor,costo_referencia,producto:productos!inner(codigo,nombre)")
        .eq("proveedor_id", id).order("id").limit(1000);
      return (desde ? query.gt("id", desde) : query).returns<(CatalogoProveedorRow & {id: string})[]>();
    });
  },
  async importar<T>(supabase: SupabaseClient, params: {
    p_proveedor: string | null; p_filas: unknown[]; p_moneda: "ARS" | "USD";
    p_cotizacion: number | null; p_clave: string | null; p_revisiones: Record<string, string> | null;
  }): Promise<Resultado<T>> {
    const { data, error } = await supabase.rpc("rpc_importar_catalogo_productos", params);
    return { data: data as T | null, error };
  },
  async copiar<T>(supabase: SupabaseClient, proveedorId: string, clave: string, items: { id: string; actual: number }[] | null): Promise<Resultado<T>> {
    const { data, error } = await supabase.rpc("rpc_copiar_costos_catalogo", { p_proveedor: proveedorId, p_clave: clave, p_items: items });
    return { data: data as T | null, error };
  },
};
