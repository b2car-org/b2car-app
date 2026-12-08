import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { ServiceError, toServiceError } from "@/app/api/serviceError";
import { normalizePagination } from "@/lib/pagination";
import type { ProductosStats } from "./contracts";
import {
  EMPTY_PRODUCTOS_STATS,
  type ProductoRow,
  type ProductoWithStocksRow,
  type CreateProductoInput,
  type ProductoRepository,
  type ListProductosFilters,
  type ListProductosResult,
  supabaseProductoRepository,
} from "./productoRepository";

export type {
  ProductoRow,
  ProductoWithStocksRow,
  CreateProductoInput,
  ProductoRepository,
  ListProductosFilters,
  ListProductosResult,
  ProductosStats,
};

export const PRODUCTOS_PAGE_SIZE = 50;
export const PRODUCTOS_MAX_PAGE_SIZE = 200;

export function createProductosService(repo: ProductoRepository = supabaseProductoRepository) {
  return {
    async list(
      supabase: SupabaseClient,
      filters?: ListProductosFilters
    ): Promise<{
      data: ProductoWithStocksRow[];
      total: number;
      stats: ProductosStats;
      page: number;
      pageSize: number;
      error: ServiceError | null;
    }> {
      const { page, pageSize } = normalizePagination(
        { page: filters?.page, pageSize: filters?.pageSize },
        { defaultPageSize: PRODUCTOS_PAGE_SIZE, maxPageSize: PRODUCTOS_MAX_PAGE_SIZE }
      );
      const { data, total, stats, error } = await repo.list(supabase, {
        ...filters,
        page,
        pageSize,
      });
      if (error) {
        return {
          data: [],
          total: 0,
          stats: { ...EMPTY_PRODUCTOS_STATS },
          page,
          pageSize,
          error: toServiceError(error),
        };
      }
      return { data, total, stats, page, pageSize, error: null };
    },

    async getById(
      supabase: SupabaseClient,
      id: string
    ): Promise<{ data: ProductoRow | null; error: ServiceError | null }> {
      const { data, error } = await repo.getById(supabase, id);
      if (error) return { data: null, error: toServiceError(error) };
      if (!data) return { data: null, error: ServiceError.NotFound };
      return { data, error: null };
    },

    async getWithStocksById(
      supabase: SupabaseClient,
      id: string
    ): Promise<{ data: ProductoWithStocksRow | null; error: ServiceError | null }> {
      const { data: producto, error: prodError } = await repo.getById(supabase, id);
      if (prodError) return { data: null, error: toServiceError(prodError) };
      if (!producto) return { data: null, error: ServiceError.NotFound };

      const { data: stocks, error: stocksError } = await repo.getStocksByProductoId(supabase, id);
      if (stocksError) return { data: null, error: toServiceError(stocksError) };

      return {
        data: {
          ...producto,
          stocks: stocks ?? [],
          talleresConStock: (stocks ?? []).length,
        },
        error: null,
      };
    },

    async create(
      supabase: SupabaseClient,
      payload: CreateProductoInput
    ): Promise<{ data: ProductoRow | null; error: ServiceError | null }> {
      const { data, error } = await repo.create(supabase, payload);
      if (error) return { data: null, error: toServiceError(error) };
      return { data, error: null };
    },

    async updateWithStocksById(
      supabase: SupabaseClient,
      id: string,
      patch: Partial<ProductoRow>
    ): Promise<{ data: ProductoWithStocksRow | null; error: ServiceError | PostgrestError | null }> {
      const { data: updated, error: updateError } = await repo.updateById(supabase, id, patch);
      if (updateError) return { data: null, error: updateError };
      if (!updated) return { data: null, error: ServiceError.NotFound };

      const { data: stocks, error: stocksError } = await repo.getStocksByProductoId(supabase, id);
      if (stocksError) return { data: null, error: stocksError };

      return {
        data: {
          ...updated,
          stocks: stocks ?? [],
          talleresConStock: (stocks ?? []).length,
        },
        error: null,
      };
    },

    async deleteById(
      supabase: SupabaseClient,
      id: string
    ): Promise<{ error: ServiceError | PostgrestError | null }> {
      const { error } = await repo.deleteById(supabase, id);
      if (error) return { error };
      return { error: null };
    },
  };
}

export const productosService = createProductosService();
