import type {
  ProductoDTO,
  ProductoDetailDTO,
  StockDTO,
  MovimientoStockDTO,
  ProductoProveedorDTO,
} from "@/model/dtos";
import type {
  CreateProductoRequest,
  CreateProductoResponse,
  GetProductoByIdResponse,
  GetProductosResponse,
  ProductosStats,
  UpdateProductoRequest,
  UpdateProductoResponse,
} from "@/app/api/productos/contracts";
import type { StockStatus } from "@/lib/stock";
import type { Producto, StockRegistro } from "@/app/providers/ProductosProvider";

export type GetProductosInput = {
  search?: string;
  categorias?: string[];
  tallerId?: string;
  estado?: StockStatus | "";
  visibilidad?: "inventario" | "esporadico" | "todos";
  proveedorId?: string;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
};

export type { ProductosStats };

export const productosClient = {
  async getAll(filters?: GetProductosInput): Promise<GetProductosResponse> {
    try {
      const params = new URLSearchParams();
      if (filters?.search?.trim()) params.set("search", filters.search.trim());
      if (filters?.categorias?.length) {
        for (const categoria of filters.categorias) {
          if (categoria.trim()) params.append("categorias", categoria.trim());
        }
      }
      if (filters?.tallerId?.trim()) params.set("tallerId", filters.tallerId.trim());
      if (filters?.estado) params.set("estado", filters.estado);
      if (filters?.visibilidad) params.set("visibilidad", filters.visibilidad);
      if (filters?.proveedorId) params.set("proveedorId", filters.proveedorId);
      if (typeof filters?.page === "number") params.set("page", String(filters.page));
      if (typeof filters?.pageSize === "number") params.set("pageSize", String(filters.pageSize));
      const qs = params.toString();
      const res = await fetch(`/api/productos${qs ? `?${qs}` : ""}`, {
        ...(filters?.signal ? { signal: filters.signal } : {}),
      });
      const body: GetProductosResponse = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return {
        data: body.data || [],
        pagination: body.pagination,
        stats: body.stats,
        error: null,
      };
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        throw err;
      }
      const message = err instanceof Error ? err.message : "Error cargando productos";
      return { data: null, error: message };
    }
  },

  async getById(id: string): Promise<GetProductoByIdResponse> {
    try {
      const res = await fetch(`/api/productos/${id}`);
      const body: GetProductoByIdResponse = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return { data: body.data || null, error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error cargando producto";
      return { data: null, error: message };
    }
  },

  async create(input: CreateProductoRequest): Promise<CreateProductoResponse> {
    try {
      const res = await fetch("/api/productos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body: CreateProductoResponse = await res.json().catch(() => ({ data: null, error: `Error ${res.status}` }));
      if (!res.ok || body?.error) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return { data: body.data || null, error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "No se pudo crear el producto";
      return { data: null, error: message };
    }
  },

  async update(id: string, input: UpdateProductoRequest): Promise<UpdateProductoResponse> {
    try {
      const res = await fetch(`/api/productos/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body: UpdateProductoResponse = await res.json().catch(() => ({ data: null, error: `Error ${res.status}` }));
      if (!res.ok || body?.error) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return { data: body.data || null, error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "No se pudo actualizar el producto";
      return { data: null, error: message };
    }
  },

  async delete(id: string): Promise<{ error?: string | null }> {
    try {
      const res = await fetch(`/api/productos/${id}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.error) {
        return { error: body?.error || `Error ${res.status}` };
      }
      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "No se pudo eliminar el producto";
      return { error: message };
    }
  },

  async exportStockExcel(): Promise<{ error?: string | null }> {
    try {
      const res = await fetch("/api/productos/export");
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        return { error: body?.error || `Error ${res.status} al descargar el archivo` };
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition");
      let filename = `inventario_${new Date().toISOString().slice(0, 10)}.xlsx`;
      if (disposition && disposition.includes("filename=")) {
        const match = disposition.match(/filename="?([^";]+)"?/);
        if (match?.[1]) filename = match[1];
      }
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error al descargar el archivo Excel";
      return { error: message };
    }
  },

  async getMovimientosStock(
    id: string,
    params?: { tallerId?: string; limit?: number; offset?: number }
  ): Promise<{ data: MovimientoStockDTO[] | null; error: string | null }> {
    try {
      const sp = new URLSearchParams();
      if (params?.tallerId) sp.set("tallerId", params.tallerId);
      if (params?.limit) sp.set("limit", String(params.limit));
      if (params?.offset) sp.set("offset", String(params.offset));
      const qs = sp.toString();
      const res = await fetch(`/api/productos/${id}/movimientos${qs ? `?${qs}` : ""}`);
      const body = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return { data: body.data || [], error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error cargando movimientos de stock";
      return { data: null, error: message };
    }
  },

  async getProveedores(
    id: string
  ): Promise<{ data: ProductoProveedorDTO[] | null; error: string | null }> {
    try {
      const res = await fetch(`/api/productos/${id}/proveedores`);
      const body = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return { data: body.data || [], error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error cargando proveedores del producto";
      return { data: null, error: message };
    }
  },
};

export function mapProductoToInventario(dto: ProductoDTO): Producto {
  return {
    id: dto.id,
    nombre: dto.nombre,
    codigo: dto.codigo,
    categorias: dto.categorias ?? [],
    precioUnitario: dto.precio_unitario ?? 0,
    costoUnitario: dto.costo_unitario ?? 0,
    talleresConStock: dto.talleresConStock ?? 0,
    showInStock: dto.show_in_stock,
    stocks: (dto.stocks ?? []).map(mapStockDtoToInventario),
  };
}

export function mapProductoDetailToInventario(dto: ProductoDetailDTO) {
  return mapProductoToInventario({
    ...(dto as unknown as ProductoDTO),
    talleresConStock: dto.stocks?.length ?? 0,
    stocks: dto.stocks ?? [],
  });
}

export function mapStockDtoToInventario(s: StockDTO): StockRegistro {
  return {
    id: s.id,
    productoId: s.productoId,
    tallerId: s.tallerId,
    stockActual: Number(s.cantidad) || 0,
    stockReservado: Number(s.cantidad_reservada) || 0,
    stockDisponible:
      s.cantidad_disponible !== undefined && s.cantidad_disponible !== null
        ? Number(s.cantidad_disponible)
        : (Number(s.cantidad) || 0) - (Number(s.cantidad_reservada) || 0),
    stockPendiente: Number(s.cantidad_pendiente) || 0,
    stockMinimo: Number(s.stock_minimo) || 0,
    stockMaximo: Number(s.stock_maximo) || 0,
    ubicacion: s.ubicacion,
    ultimaActualizacion: isoToShortEsDate(s.updated_at),
    historialMovimientos: [],
  };
}

function formatShortEsDate(d: Date) {
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = String(d.getFullYear());
  return `${day}/${month}/${year}`;
}

function isoToShortEsDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return formatShortEsDate(d);
}

