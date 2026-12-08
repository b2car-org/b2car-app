import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { fetchAllByCursor } from "@/lib/pagination";

type CatalogoGeneralRow = {
  codigo: string; nombre: string; marca: string | null; modelo: string | null; descripcion: string | null;
  categorias: string[]; costo_unitario: number; precio_unitario: number;
};
type CatalogoProveedorRow = {
  codigo_proveedor: string | null; costo_referencia: number; producto: { codigo: string; nombre: string };
};
type Resultado<T> = { data: T | null; error: PostgrestError | null };
async function fetchCatalogoResult<T extends { id: string }>(
  cargar: (desde: string | undefined, limit: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
): Promise<{ data: T[] | null; error: PostgrestError | null }> {
  const { data, error } = await fetchAllByCursor(cargar);
  return error ? { data: null, error } : { data, error: null };
}

export const catalogoRepository = {
  general(supabase: SupabaseClient) {
    return fetchCatalogoResult((desde, limit) => {
      const query = supabase
        .from("productos")
        .select("id,codigo,nombre,marca,modelo,descripcion,categorias,costo_unitario,precio_unitario")
        .order("id")
        .limit(limit);
      return (desde ? query.gt("id", desde) : query).returns<(CatalogoGeneralRow & { id: string })[]>();
    });
  },
  async proveedor(supabase: SupabaseClient, id: string) {
    const { error } = await supabase.from("proveedores").select("id").eq("id", id).single();
    if (error) return { data: null, error };
    return fetchCatalogoResult((desde, limit) => {
      const query = supabase
        .from("productos_proveedores")
        .select("id,codigo_proveedor,costo_referencia,producto:productos!inner(codigo,nombre)")
        .eq("proveedor_id", id)
        .order("id")
        .limit(limit);
      return (desde ? query.gt("id", desde) : query).returns<(CatalogoProveedorRow & { id: string })[]>();
    });
  },
  async importar<T>(supabase: SupabaseClient, params: {
    p_proveedor: string | null; p_filas: unknown[]; p_moneda: "ARS" | "USD";
    p_cotizacion: number | null; p_clave: string | null; p_revisiones: Record<string, string> | null;
    p_taller_ubicacion?: string | null;
  }): Promise<Resultado<T>> {
    const { data, error } = await supabase.rpc("rpc_importar_catalogo_productos", params);
    return { data: data as T | null, error };
  },
  async productosPorCodigo(supabase: SupabaseClient, codigos: string[]) {
    const productos: { id: string; codigo: string }[] = [];
    for (let i = 0; i < codigos.length; i += 500) {
      const { data } = await supabase.from("productos").select("id,codigo").in("codigo", codigos.slice(i, i + 500))
        .returns<{ id: string; codigo: string }[]>();
      productos.push(...(data ?? []));
    }
    return productos;
  },
  async crearStock(supabase: SupabaseClient, params: { tallerId: string; productoId: string; cantidad: number; clave: string }) {
    const { error } = await supabase.rpc("rpc_crear_stock", {
      p_taller_id: params.tallerId, p_producto_id: params.productoId, p_cantidad_inicial: params.cantidad,
      p_idempotency_key: params.cantidad > 0 ? params.clave : null,
    });
    return error;
  },
  async copiar<T>(supabase: SupabaseClient, proveedorId: string, clave: string, items: { id: string; actual: number }[] | null): Promise<Resultado<T>> {
    const { data, error } = await supabase.rpc("rpc_copiar_costos_catalogo", { p_proveedor: proveedorId, p_clave: clave, p_items: items });
    return { data: data as T | null, error };
  },
};
