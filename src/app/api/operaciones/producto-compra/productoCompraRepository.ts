import type { SupabaseClient } from "@supabase/supabase-js";
import type { PrepararProductoCompraInput, ProductoCompraPreparado } from "./contracts";

export const productoCompraRepository = {
  async buscar(supabase: SupabaseClient, term: string) {
    const pattern = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
    const [exacto, codigo, nombre] = await Promise.all([
      supabase.from("productos").select("id,nombre,codigo")
        .eq("codigo", term.toUpperCase()).maybeSingle(),
      supabase.from("productos").select("id,nombre,codigo")
        .ilike("codigo", pattern).order("codigo").limit(12),
      supabase.from("productos").select("id,nombre,codigo")
        .ilike("nombre", pattern).order("nombre").limit(12),
    ]);
    const error = exacto.error ?? codigo.error ?? nombre.error;
    if (error) return { data: null, error };

    const matches = new Map(
      [
        ...(exacto.data ? [exacto.data] : []),
        ...(codigo.data ?? []),
        ...(nombre.data ?? []),
      ].map((producto) => [producto.id, producto]),
    );
    return { data: [...matches.values()].slice(0, 12), error: null };
  },

  async preparar(supabase: SupabaseClient, input: PrepararProductoCompraInput) {
    const { data, error } = await supabase.rpc("rpc_preparar_producto_compra", {
      p_taller_id: input.tallerId,
      p_proveedor_id: input.proveedorId,
      p_producto_id: input.productoId,
      p_nombre: input.modo === "crear" ? input.nombre : null,
      p_codigo: input.modo === "crear" ? input.codigo : null,
      p_codigo_proveedor: input.codigoProveedor || null,
      p_costo_unitario: input.modo === "crear" ? input.costoUnitario ?? 0 : 0,
      p_precio_unitario: input.modo === "crear" ? input.precioUnitario ?? 0 : 0,
      p_categorias: input.modo === "crear" ? input.categorias ?? [] : [],
      p_stock_minimo: input.stockMinimo ?? 0,
      p_stock_maximo: input.stockMaximo ?? 0,
    });
    return { data: data as ProductoCompraPreparado | null, error };
  },
};
