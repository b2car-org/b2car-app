"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { StockItem } from "@/model/stock";
import type { StockItemDTO } from "@/model/dtos";
import type { PaginationMeta } from "@/lib/pagination";
import { stocksClient } from "@/clients/stocksClient";
import { logger } from "@/lib/logger";

export const STOCKS_PAGE_SIZE = 50;

export type UpsertStockInput = {
  productoId: string;
  tallerId: string;
  stockActual?: number;
  stockMinimo?: number;
  stockMaximo?: number;
  ubicacion?: string | null;
};

export type SearchStocksOptions = {
  tallerId?: string;
  proveedorId?: string;
  pageSize?: number;
  signal?: AbortSignal;
};

const DEFAULT_PAGINATION: PaginationMeta = {
  page: 1,
  pageSize: STOCKS_PAGE_SIZE,
  total: 0,
  totalPages: 0,
};

type InventarioContextType = {
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  pagination: PaginationMeta;
  inventario: StockItem[];
  loadInventarioByTaller: (
    tallerId: string,
    options?: { page?: number; pageSize?: number }
  ) => Promise<void>;
  loadMore: () => Promise<void>;
  searchStocks: (search: string, options?: SearchStocksOptions) => Promise<StockItem[]>;
  getStockById: (id: string, options?: { silent?: boolean }) => Promise<StockItem | null>;

  upsertStock: (input: UpsertStockInput) => Promise<StockItem | null>;
};

const InventarioContext = createContext<InventarioContextType | null>(null);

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

function sameProveedorCatalogo(
  a?: StockItem["proveedorCatalogo"],
  b?: StockItem["proveedorCatalogo"]
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.proveedorId === b.proveedorId &&
    a.codigoProveedor === b.codigoProveedor &&
    a.costoReferencia === b.costoReferencia
  );
}

function mergeStockItems(current: StockItem[], incoming: StockItem[]): StockItem[] {
  if (incoming.length === 0) return current;
  const byId = new Map(current.map((item) => [item.id, item]));
  let changed = false;
  for (const item of incoming) {
    const existing = byId.get(item.id);
    const mergedItem =
      !item.proveedorCatalogo && existing?.proveedorCatalogo
        ? { ...item, proveedorCatalogo: existing.proveedorCatalogo }
        : item;
    if (
      !existing ||
      existing.ultimaActualizacion !== mergedItem.ultimaActualizacion ||
      existing.stockActual !== mergedItem.stockActual ||
      !sameProveedorCatalogo(existing.proveedorCatalogo, mergedItem.proveedorCatalogo)
    ) {
      byId.set(item.id, mergedItem);
      changed = true;
    }
  }
  return changed ? Array.from(byId.values()) : current;
}

export function InventarioProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [inventario, setInventario] = useState<StockItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(DEFAULT_PAGINATION);

  const activeTallerIdRef = useRef<string>("");
  const requestIdRef = useRef(0);
  const stockCacheRef = useRef<Map<string, StockItem>>(new Map());

  const mapStockItemDtoToUi = useCallback((dto: StockItemDTO): StockItem | null => {
    const p = dto.producto;
    if (!p) return null;
    return {
      id: dto.id,
      productoId: dto.productoId,
      tallerId: dto.tallerId,
      nombre: p.nombre ?? dto.productoId,
      codigo: p.codigo ?? "",
      categorias: p.categorias ?? [],
      stockActual: Number(dto.cantidad) || 0,
      stockReservado: Number(dto.cantidad_reservada) || 0,
      stockPendiente: Number(dto.cantidad_pendiente) || 0,
      stockDisponible:
        dto.cantidad_disponible !== undefined && dto.cantidad_disponible !== null
          ? Number(dto.cantidad_disponible)
          : (Number(dto.cantidad) || 0) - (Number(dto.cantidad_reservada) || 0),
      stockMinimo: Number(dto.stock_minimo) || 0,
      stockMaximo: Number(dto.stock_maximo) || 0,
      ubicacion: dto.ubicacion,
      costoUnitario: Number(p.costo_unitario) || 0,
      precioUnitario: Number(p.precio_unitario) || 0,
      ivaAlicuotaId: p.iva_alicuota_id ?? null,
      showInStock: dto.producto?.show_in_stock ?? true,
      ultimaActualizacion: isoToShortEsDate(dto.updated_at),
      historialMovimientos: [],
      ...(dto.proveedor_catalogo
        ? {
            proveedorCatalogo: {
              proveedorId: dto.proveedor_catalogo.proveedor_id,
              codigoProveedor: dto.proveedor_catalogo.codigo_proveedor ?? null,
              costoReferencia: Number(dto.proveedor_catalogo.costo_referencia) || 0,
            },
          }
        : {}),
    };
  }, []);

  const cacheStockItems = useCallback((items: StockItem[]) => {
    for (const item of items) {
      stockCacheRef.current.set(item.id, item);
    }
  }, []);

  const loadInventarioByTaller = useCallback(
    async (tallerId: string, options?: { page?: number; pageSize?: number }) => {
      const id = String(tallerId ?? "").trim();
      if (!id) return;
      const targetPage = options?.page ?? 1;
      const targetPageSize = options?.pageSize ?? STOCKS_PAGE_SIZE;
      const isNextPage = targetPage > 1;

      activeTallerIdRef.current = id;
      const requestId = ++requestIdRef.current;

      if (isNextPage) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }

      try {
        const stocksRes = await stocksClient.getAll({
          tallerId: id,
          page: targetPage,
          pageSize: targetPageSize,
        });
        logger.debug("Stocks response:", stocksRes);

        if (requestId !== requestIdRef.current) return;

        if (stocksRes.error || !stocksRes.data) {
          if (!isNextPage) {
            setInventario([]);
            setPagination({
              page: targetPage,
              pageSize: targetPageSize,
              total: 0,
              totalPages: 0,
            });
          }
          return;
        }

        const items = stocksRes.data
          .map(mapStockItemDtoToUi)
          .filter((item): item is StockItem => item !== null);
        cacheStockItems(items);

        setInventario((previous) => (isNextPage ? mergeStockItems(previous, items) : items));
        setPagination(
          stocksRes.pagination ?? {
            page: targetPage,
            pageSize: targetPageSize,
            total: items.length,
            totalPages: items.length > 0 ? 1 : 0,
          }
        );
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [cacheStockItems, mapStockItemDtoToUi]
  );

  const hasMore = useMemo(
    () => inventario.length < pagination.total && pagination.page < pagination.totalPages,
    [inventario.length, pagination.page, pagination.total, pagination.totalPages]
  );

  const loadMore = useCallback(async () => {
    const tallerId = activeTallerIdRef.current;
    if (!tallerId || isLoading || isLoadingMore || !hasMore) return;
    await loadInventarioByTaller(tallerId, {
      page: pagination.page + 1,
      pageSize: pagination.pageSize || STOCKS_PAGE_SIZE,
    });
  }, [hasMore, isLoading, isLoadingMore, loadInventarioByTaller, pagination.page, pagination.pageSize]);

  const searchStocks = useCallback(
    async (search: string, options?: SearchStocksOptions): Promise<StockItem[]> => {
      const targetTallerId = options?.tallerId?.trim() || activeTallerIdRef.current || undefined;
      try {
        const res = await stocksClient.getAll({
          tallerId: targetTallerId,
          search: search.trim() || undefined,
          proveedorId: options?.proveedorId,
          page: 1,
          pageSize: options?.pageSize ?? 25,
          signal: options?.signal,
        });
        if (res.error || !res.data) return [];
        const items = res.data
          .map(mapStockItemDtoToUi)
          .filter((item): item is StockItem => item !== null);
        cacheStockItems(items);
        if (!targetTallerId || targetTallerId === activeTallerIdRef.current) {
          setInventario((previous) => mergeStockItems(previous, items));
        }
        return items;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          throw err;
        }
        return [];
      }
    },
    [cacheStockItems, mapStockItemDtoToUi]
  );

  const getStockById = useCallback(
    async (id: string, options?: { silent?: boolean }) => {
      const stockId = String(id ?? "").trim();
      if (!stockId) return null;
      if (options?.silent) {
        const cached = stockCacheRef.current.get(stockId);
        if (cached) return cached;
      } else {
        setIsLoading(true);
      }
      try {
        const res = await stocksClient.getById(stockId);
        if (!res.data) return null;
        const mapped = mapStockItemDtoToUi(res.data as unknown as StockItemDTO);
        if (mapped) {
          stockCacheRef.current.set(mapped.id, mapped);
          if (!activeTallerIdRef.current || mapped.tallerId === activeTallerIdRef.current) {
            setInventario((previous) => mergeStockItems(previous, [mapped]));
          }
        }
        return mapped;
      } catch {
        return null;
      } finally {
        if (!options?.silent) {
          setIsLoading(false);
        }
      }
    },
    [mapStockItemDtoToUi]
  );

  const upsertStock = useCallback(
    async (input: UpsertStockInput): Promise<StockItem | null> => {
      setIsLoading(true);
      try {
        const res = await stocksClient.upsert({
          tallerId: input.tallerId,
          productoId: input.productoId,
          cantidad: input.stockActual,
          stock_minimo: input.stockMinimo,
          stock_maximo: input.stockMaximo,
          ubicacion: input.ubicacion,
        });
        logger.debug("Upsert stock response:", res);
        if (!res.data) {
          const error = new Error(res.error || "No se pudo guardar el stock");
          (error as Error & { status?: number }).status = res.status;
          throw error;
        }
        await loadInventarioByTaller(input.tallerId);
        return mapStockItemDtoToUi(res.data as StockItemDTO);
      } finally {
        setIsLoading(false);
      }
    },
    [loadInventarioByTaller, mapStockItemDtoToUi]
  );

  const value = useMemo<InventarioContextType>(
    () => ({
      isLoading,
      isLoadingMore,
      hasMore,
      pagination,
      inventario,
      loadInventarioByTaller,
      loadMore,
      searchStocks,
      getStockById,
      upsertStock,
    }),
    [
      isLoading,
      isLoadingMore,
      hasMore,
      pagination,
      inventario,
      loadInventarioByTaller,
      loadMore,
      searchStocks,
      getStockById,
      upsertStock,
    ]
  );

  return <InventarioContext.Provider value={value}>{children}</InventarioContext.Provider>;
}

export function useOptionalInventario() {
  return useContext(InventarioContext);
}

export function useInventario(tallerId?: string) {
  const ctx = useContext(InventarioContext);
  if (!ctx) throw new Error("useInventario debe usarse dentro de InventarioProvider");
  const { loadInventarioByTaller } = ctx;

  useEffect(() => {
    if (!tallerId) return;
    void loadInventarioByTaller(tallerId);
  }, [loadInventarioByTaller, tallerId]);

  return {
    ...ctx,
    tallerId: tallerId || null,
  } as const;
}
