import type {
  PrepararProductoCompraInput,
  ProductoCatalogoCompra,
  ProductoCompraPreparado,
  ProductoCompraResponse,
} from "@/app/api/operaciones/producto-compra/contracts";

const PATH = "/api/operaciones/producto-compra";

export const productoCompraClient = {
  async buscar(term: string, signal: AbortSignal): Promise<ProductoCompraResponse<ProductoCatalogoCompra[]>> {
    const res = await fetch(`${PATH}?${new URLSearchParams({ search: term })}`, { signal });
    if (!res.ok) return { data: null, error: "No se pudo buscar en el catálogo." };
    return res.json();
  },

  async preparar(input: PrepararProductoCompraInput): Promise<ProductoCompraResponse<ProductoCompraPreparado>> {
    const res = await fetch(PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.status === 401) return { data: null, error: "La sesión ya no está disponible." };
    if (res.status === 403) return { data: null, error: "No tenés permiso para preparar este producto, vincularlo o configurarlo en el taller." };
    return res.json();
  },
};
