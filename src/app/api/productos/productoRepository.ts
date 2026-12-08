import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { StockRow } from "../stocks/stocksService";
import type { ProductosStats } from "./contracts";
import type { StockStatus } from "@/lib/stock";
import { ServiceError, toServiceError } from "@/app/api/serviceError";

export type ProductoRow = {
  id: string;
  tenantId: string;
  codigo: string;
  nombre: string;
  marca: string | null;
  modelo: string | null;
  descripcion: string | null;
  precio_unitario: number;
  costo_unitario: number;
  iva_alicuota_id?: number | null;
  categorias: string[] | null;
  show_in_stock: boolean;
  created_at: string;
  updated_at: string;
};

export type ProductoWithStocksRow = ProductoRow & {
  talleresConStock: number;
  stocks: StockRow[];
};

export type CreateProductoInput = Omit<ProductoRow, "id" | "tenantId" | "created_at" | "updated_at">;

export type ListProductosFilters = {
  search?: string;
  categorias?: string[];
  tallerId?: string;
  estado?: StockStatus | "";
  visibilidad?: "inventario" | "esporadico" | "todos";
  proveedorId?: string;
  page?: number;
  pageSize?: number;
};

export type ListProductosResult = {
  data: ProductoWithStocksRow[];
  total: number;
  stats: ProductosStats;
  error: PostgrestError | null;
};

export const EMPTY_PRODUCTOS_STATS: ProductosStats = {
  total: 0,
  criticos: 0,
  bajos: 0,
  altos: 0,
  normales: 0,
};

function normalizeStats(raw: unknown): ProductosStats {
  if (!raw || typeof raw !== "object") return { ...EMPTY_PRODUCTOS_STATS };
  const stats = raw as Record<string, unknown>;
  return {
    total: Number(stats.total) || 0,
    criticos: Number(stats.criticos) || 0,
    bajos: Number(stats.bajos) || 0,
    altos: Number(stats.altos) || 0,
    normales: Number(stats.normales) || 0,
  };
}

export interface ProductoRepository {
  list(
    supabase: SupabaseClient,
    filters?: ListProductosFilters
  ): Promise<ListProductosResult>;
  getById(supabase: SupabaseClient, id: string): Promise<{ data: ProductoRow | null; error: PostgrestError | null }>;
  getStocksByProductoId(supabase: SupabaseClient, productoId: string): Promise<{ data: StockRow[]; error: PostgrestError | null }>;
  create(supabase: SupabaseClient, payload: CreateProductoInput): Promise<{ data: ProductoRow | null; error: PostgrestError | null }>;
  updateById(supabase: SupabaseClient, id: string, patch: Partial<ProductoRow>): Promise<{ data: ProductoRow | null; error: PostgrestError | null }>;
  deleteById(supabase: SupabaseClient, id: string): Promise<{ error: ServiceError | PostgrestError | null }>;
}

export const supabaseProductoRepository: ProductoRepository = {
  async list(supabase: SupabaseClient, filters?: ListProductosFilters): Promise<ListProductosResult> {
    const categorias = filters?.categorias?.filter(Boolean) ?? [];
    const { data, error } = await supabase.rpc("rpc_listar_productos_paginados", {
      p_search: filters?.search?.trim() || null,
      p_categorias: categorias.length > 0 ? categorias : null,
      p_taller_id: filters?.tallerId?.trim() || null,
      p_estado: filters?.estado?.trim() || null,
      p_visibilidad: filters?.visibilidad || "todos",
      p_proveedor_id: filters?.proveedorId?.trim() || null,
      p_page: filters?.page ?? 1,
      p_page_size: filters?.pageSize ?? 50,
    });

    if (error) {
      return { data: [], total: 0, stats: { ...EMPTY_PRODUCTOS_STATS }, error };
    }

    const payload = (data ?? {}) as {
      items?: unknown;
      total?: unknown;
      stats?: unknown;
    };

    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    const mapped: ProductoWithStocksRow[] = rawItems.map((item) => {
      const row = item as Record<string, unknown>;
      const stocks = Array.isArray(row.stocks) ? (row.stocks as StockRow[]) : [];
      return {
        ...(row as unknown as ProductoWithStocksRow),
        stocks,
        talleresConStock:
          typeof row.talleresConStock === "number" ? row.talleresConStock : stocks.length,
      };
    });

    return {
      data: mapped,
      total: Number(payload.total) || 0,
      stats: normalizeStats(payload.stats),
      error: null,
    };
  },

  async getById(supabase: SupabaseClient, id: string) {
    const { data, error } = await supabase
      .from("productos")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    return { data: (data ?? null) as ProductoRow | null, error };
  },

  async getStocksByProductoId(supabase: SupabaseClient, productoId: string) {
    const { data, error } = await supabase
      .from("stocks")
      .select("*")
      .eq("producto_id", productoId);

    return { data: (data ?? []) as StockRow[], error };
  },

  async create(supabase: SupabaseClient, payload: CreateProductoInput) {
    const { data, error } = await supabase
      .from("productos")
      .insert([payload])
      .select("*")
      .single();

    return { data: (data ?? null) as ProductoRow | null, error };
  },

  async updateById(supabase: SupabaseClient, id: string, patch: Partial<ProductoRow>) {
    const { data, error } = await supabase
      .from("productos")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    return { data: (data ?? null) as ProductoRow | null, error };
  },

  async deleteById(supabase: SupabaseClient, id: string) {
    const { error: stockError } = await supabase.from("stocks").delete().eq("producto_id", id);
    if (stockError) {
      return { error: toServiceError(stockError) ?? stockError };
    }
    const { error, count } = await supabase
      .from("productos")
      .delete({ count: "exact" })
      .eq("id", id);

    if (error) return { error: toServiceError(error) ?? error };
    if (count === 0) return { error: ServiceError.NotFound };
    return { error: null };
  },
};
