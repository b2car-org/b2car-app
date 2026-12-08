"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { StockMovement } from "@/model/stock";
import {
  productosClient,
  mapProductoDetailToInventario,
  mapProductoToInventario,
  mapStockDtoToInventario,
  type GetProductosInput,
  type ProductosStats,
} from "@/clients/productosClient";
import { stocksClient } from "@/clients/stocksClient";
import type { ProductoDetailDTO } from "@/model/dtos";
import type { PaginationMeta } from "@/lib/pagination";
import type { StockStatus } from "@/lib/stock";

export const PRODUCTOS_PAGE_SIZE = 50;

export const INVENTARIO_CATEGORIAS_DISPONIBLES = [
  "Aceites y Lubricantes",
  "Filtros",
  "Frenos",
  "Suspensión",
  "Motor",
  "Eléctrico",
  "Carrocería",
  "Neumáticos",
  "Herramientas",
  "Accesorios",
] as const;

export type StockRegistro = {
  id: string;
  productoId: string;
  tallerId: string;
  stockActual: number;
  stockReservado?: number;
  stockDisponible?: number;
  stockPendiente?: number;
  stockMinimo: number;
  stockMaximo: number;
  ubicacion?: string | null;
  ultimaActualizacion: string;
  historialMovimientos: StockMovement[];
};

export type Producto = {
  id: string;
  nombre: string;
  codigo: string;
  categorias: string[];
  talleresConStock: number;
  precioUnitario: number;
  costoUnitario: number;
  showInStock: boolean;
  stocks: StockRegistro[];
};

export type CreateProductoInput = Omit<Producto, "id" | "talleresConStock" | "showInStock" | "stocks"> & {
  id?: string;
  marca?: string;
  modelo?: string;
};
export type UpdateProductoInput = Partial<Omit<Producto, "id" | "talleresConStock" | "showInStock" | "stocks">>;
export type SaveProductoStockInput = {
  stockId?: string;
  productoId: string;
  tallerId: string;
  stockActual: number;
  stockMinimo: number;
  stockMaximo: number;
  ubicacion?: string | null;
};

export type SaveProductoStockResult = {
  stock: StockRegistro | null;
  error: string | null;
  status?: number;
};

export type CreateProductoResult = { producto: Producto | null; error: string | null };

export type ProductosListQuery = {
  search?: string;
  categorias?: string[];
  tallerId?: string;
  estado?: StockStatus | "";
  visibilidad?: "inventario" | "esporadico" | "todos";
};

const EMPTY_STATS: ProductosStats = {
  total: 0,
  criticos: 0,
  bajos: 0,
  altos: 0,
  normales: 0,
};

const DEFAULT_PAGINATION: PaginationMeta = {
  page: 1,
  pageSize: PRODUCTOS_PAGE_SIZE,
  total: 0,
  totalPages: 0,
};

type ProductosContextType = {
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  pagination: PaginationMeta;
  stats: ProductosStats;
  categoriasDisponibles: readonly string[];
  productos: Producto[];
  fetchProductos: (params?: GetProductosInput) => Promise<Producto[]>;
  loadProductos: () => Promise<void>;
  loadMore: () => Promise<void>;
  searchProductos: (search: string, options?: { pageSize?: number; signal?: AbortSignal }) => Promise<Producto[]>;
  getProductoById: (
    productoId: string,
    options?: { silent?: boolean }
  ) => Promise<{ producto: Producto; stocks: StockRegistro[] } | null>;
  createProducto: (input: CreateProductoInput) => Promise<CreateProductoResult>;
  updateProducto: (productoId: string, input: UpdateProductoInput) => Promise<Producto | null>;
  updateShowInStock: (productoId: string, showInStock: boolean) => Promise<boolean>;
  saveProductoStock: (input: SaveProductoStockInput) => Promise<SaveProductoStockResult>;
  removeProductoStock: (stockId: string) => Promise<boolean>;
  removeProducto: (productoId: string) => Promise<void>;
};

const ProductosContext = createContext<ProductosContextType | null>(null);

function getResponseStatus(res: unknown): number | undefined {
  if (!res || typeof res !== "object" || !("status" in res)) return undefined;
  const status = (res as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

export function ProductosProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(DEFAULT_PAGINATION);
  const [stats, setStats] = useState<ProductosStats>(EMPTY_STATS);

  const lastQueryRef = useRef<ProductosListQuery>({ visibilidad: "todos" });
  const requestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const hasFetchedRef = useRef(false);
  const productoCacheRef = useRef<Map<string, Producto>>(new Map());

  const cacheProductos = useCallback((items: Producto[]) => {
    for (const item of items) {
      productoCacheRef.current.set(item.id, item);
    }
  }, []);

  const fetchProductos = useCallback(
    async (params?: GetProductosInput): Promise<Producto[]> => {
      hasFetchedRef.current = true;
      const targetPage = params?.page ?? 1;
      const targetPageSize = params?.pageSize ?? PRODUCTOS_PAGE_SIZE;
      const isNextPage = targetPage > 1;

      const nextQuery: ProductosListQuery = {
        search: params?.search,
        categorias: params?.categorias,
        tallerId: params?.tallerId,
        estado: params?.estado,
        visibilidad: params?.visibilidad ?? "todos",
      };
      lastQueryRef.current = nextQuery;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const signal = params?.signal
        ? AbortSignal.any([controller.signal, params.signal])
        : controller.signal;

      const requestId = ++requestIdRef.current;

      if (isNextPage) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }

      try {
        const res = await productosClient.getAll({
          ...nextQuery,
          proveedorId: params?.proveedorId,
          page: targetPage,
          pageSize: targetPageSize,
          signal,
        });

        if (requestId !== requestIdRef.current) return [];

        if (res.error || !res.data) {
          if (!isNextPage) {
            setProductos([]);
            setPagination({
              page: targetPage,
              pageSize: targetPageSize,
              total: 0,
              totalPages: 0,
            });
            setStats(EMPTY_STATS);
          }
          return [];
        }

        const mapped = res.data.map(mapProductoToInventario);
        cacheProductos(mapped);

        setProductos((previous) => {
          if (!isNextPage) return mapped;
          const seen = new Set(previous.map((item) => item.id));
          return [...previous, ...mapped.filter((item) => !seen.has(item.id))];
        });

        const nextPagination: PaginationMeta = res.pagination ?? {
          page: targetPage,
          pageSize: targetPageSize,
          total: mapped.length,
          totalPages: mapped.length > 0 ? 1 : 0,
        };
        setPagination(nextPagination);
        if (res.stats) {
          setStats(res.stats);
        }

        return mapped;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          return [];
        }
        if (requestId === requestIdRef.current && !isNextPage) {
          setProductos([]);
        }
        return [];
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [cacheProductos]
  );

  const loadProductos = useCallback(async () => {
    await fetchProductos({
      ...lastQueryRef.current,
      page: 1,
      pageSize: PRODUCTOS_PAGE_SIZE,
    });
  }, [fetchProductos]);

  const hasMore = useMemo(
    () => productos.length < pagination.total && pagination.page < pagination.totalPages,
    [productos.length, pagination.page, pagination.total, pagination.totalPages]
  );

  const loadMore = useCallback(async () => {
    if (isLoading || isLoadingMore || !hasMore) return;
    await fetchProductos({
      ...lastQueryRef.current,
      page: pagination.page + 1,
      pageSize: pagination.pageSize || PRODUCTOS_PAGE_SIZE,
    });
  }, [fetchProductos, hasMore, isLoading, isLoadingMore, pagination.page, pagination.pageSize]);

  const searchProductos = useCallback(
    async (
      search: string,
      options?: { pageSize?: number; signal?: AbortSignal }
    ): Promise<Producto[]> => {
      try {
        const res = await productosClient.getAll({
          search: search.trim() || undefined,
          visibilidad: "todos",
          page: 1,
          pageSize: options?.pageSize ?? 25,
          signal: options?.signal,
        });
        if (res.error || !res.data) return [];
        const mapped = res.data.map(mapProductoToInventario);
        cacheProductos(mapped);
        return mapped;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          throw err;
        }
        return [];
      }
    },
    [cacheProductos]
  );

  const getProductoById = useCallback(
    async (productoId: string, options?: { silent?: boolean }) => {
      const id = String(productoId ?? "").trim();
      if (!id) return null;
      if (options?.silent) {
        const cached = productoCacheRef.current.get(id);
        if (cached) {
          return { producto: cached, stocks: cached.stocks ?? [] };
        }
      } else {
        setIsLoading(true);
      }
      try {
        const res = await productosClient.getById(id);
        if (!res.data) return null;
        const dto = res.data as ProductoDetailDTO;
        const mapped = mapProductoDetailToInventario(dto);
        productoCacheRef.current.set(mapped.id, mapped);
        return {
          producto: mapped,
          stocks: (dto.stocks ?? []).map(mapStockDtoToInventario),
        };
      } catch {
        return null;
      } finally {
        if (!options?.silent) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  const createProducto = useCallback(
    async (input: CreateProductoInput): Promise<CreateProductoResult> => {
      setIsLoading(true);
      try {
        const res = await productosClient.create({
          codigo: input.codigo.trim(),
          nombre: input.nombre.trim(),
          marca: input.marca?.trim() || undefined,
          modelo: input.modelo?.trim() || undefined,
          precio_unitario: input.precioUnitario ?? 0,
          costo_unitario: input.costoUnitario ?? 0,
          categorias: input.categorias ?? [],
        });
        if (!res.data) return { producto: null, error: res.error ?? "No se pudo crear el producto" };
        const mapped = mapProductoToInventario(res.data);
        productoCacheRef.current.set(mapped.id, mapped);
        await loadProductos();
        return { producto: mapped, error: null };
      } finally {
        setIsLoading(false);
      }
    },
    [loadProductos]
  );

  const updateProducto = useCallback(
    async (productoId: string, input: UpdateProductoInput) => {
      setIsLoading(true);
      try {
        const res = await productosClient.update(productoId, {
          codigo: input.codigo,
          nombre: input.nombre,
          categorias: input.categorias,
          precio_unitario: input.precioUnitario,
          costo_unitario: input.costoUnitario,
        });
        if (!res.data) return null;
        const mapped = mapProductoDetailToInventario(res.data as unknown as ProductoDetailDTO);
        productoCacheRef.current.set(mapped.id, mapped);
        await loadProductos();
        return mapped;
      } finally {
        setIsLoading(false);
      }
    },
    [loadProductos]
  );

  const updateShowInStock = useCallback(async (productoId: string, showInStock: boolean): Promise<boolean> => {
    try {
      const res = await productosClient.update(productoId, { show_in_stock: showInStock });
      return !res.error;
    } catch {
      return false;
    }
  }, []);

  const saveProductoStock = useCallback(async (input: SaveProductoStockInput): Promise<SaveProductoStockResult> => {
    setIsLoading(true);
    try {
      const payload = {
        cantidad: input.stockActual,
        stock_minimo: input.stockMinimo,
        stock_maximo: input.stockMaximo,
        ...(input.ubicacion !== undefined ? { ubicacion: input.ubicacion } : {}),
      };
      const res = input.stockId
        ? await stocksClient.update(input.stockId, payload)
        : await stocksClient.upsert({
            productoId: input.productoId,
            tallerId: input.tallerId,
            ...payload,
          });

      if (!res.data) {
        return {
          stock: null,
          error: res.error ?? "No se pudo guardar el stock",
          status: getResponseStatus(res),
        };
      }

      return { stock: mapStockDtoToInventario(res.data), error: null, status: getResponseStatus(res) };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const removeProductoStock = useCallback(async (stockId: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await stocksClient.delete(stockId);
      return !res.error;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const removeProducto = useCallback(
    async (productoId: string) => {
      setIsLoading(true);
      try {
        const res = await productosClient.delete(productoId);
        if (res.error) {
          throw new Error(res.error);
        }
        productoCacheRef.current.delete(productoId);
        await loadProductos();
      } finally {
        setIsLoading(false);
      }
    },
    [loadProductos]
  );

  const value = useMemo<ProductosContextType>(
    () => ({
      isLoading,
      isLoadingMore,
      hasMore,
      pagination,
      stats,
      categoriasDisponibles: INVENTARIO_CATEGORIAS_DISPONIBLES as readonly string[],
      productos,
      fetchProductos,
      loadProductos,
      loadMore,
      searchProductos,
      getProductoById,
      createProducto,
      updateProducto,
      updateShowInStock,
      saveProductoStock,
      removeProductoStock,
      removeProducto,
    }),
    [
      isLoading,
      isLoadingMore,
      hasMore,
      pagination,
      stats,
      productos,
      fetchProductos,
      loadProductos,
      loadMore,
      searchProductos,
      getProductoById,
      createProducto,
      updateProducto,
      updateShowInStock,
      saveProductoStock,
      removeProductoStock,
      removeProducto,
    ]
  );

  useEffect(() => {
    if (!hasFetchedRef.current) {
      void fetchProductos({ visibilidad: "todos", page: 1, pageSize: PRODUCTOS_PAGE_SIZE });
    }
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchProductos]);

  return <ProductosContext.Provider value={value}>{children}</ProductosContext.Provider>;
}

export function useOptionalProductos() {
  return useContext(ProductosContext);
}

export function useProductos() {
  const ctx = useContext(ProductosContext);
  if (!ctx) throw new Error("useProductos debe usarse dentro de ProductosProvider");
  return ctx;
}
