import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { InventarioProvider, STOCKS_PAGE_SIZE, useInventario } from "./InventarioProvider";

vi.mock("@/clients/stocksClient", () => ({
  stocksClient: {
    getAll: vi.fn(),
    getById: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

import { stocksClient } from "@/clients/stocksClient";

function makeStockItemDto(id: string, nombre: string) {
  return {
    id,
    tallerId: "T-1",
    productoId: `P-${id}`,
    cantidad: 5,
    cantidad_reservada: 0,
    cantidad_pendiente: 0,
    cantidad_disponible: 5,
    stock_minimo: 1,
    stock_maximo: 10,
    ubicacion: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    producto: {
      id: `P-${id}`,
      codigo: `COD-${id}`,
      nombre,
      marca: null,
      modelo: null,
      descripcion: null,
      precio_unitario: 1000,
      costo_unitario: 500,
      categorias: [],
      show_in_stock: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    },
  };
}

describe("InventarioProvider / useInventario", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(stocksClient.getAll).mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: STOCKS_PAGE_SIZE, total: 0, totalPages: 0 },
      error: null,
    });
  });

  it("carga inventario una sola vez por tallerId (evita loop de recarga)", async () => {
    renderHook(() => useInventario("T-1"), {
      wrapper: ({ children }) => <InventarioProvider>{children}</InventarioProvider>,
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(stocksClient.getAll).toHaveBeenCalledTimes(1);
    expect(stocksClient.getAll).toHaveBeenCalledWith({
      tallerId: "T-1",
      page: 1,
      pageSize: STOCKS_PAGE_SIZE,
    });
  });

  it("soporta loadMore y searchStocks integrando resultados al inventario", async () => {
    vi.mocked(stocksClient.getAll)
      .mockResolvedValueOnce({
        data: [makeStockItemDto("S-1", "Filtro A")],
        pagination: { page: 1, pageSize: 1, total: 2, totalPages: 2 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: [makeStockItemDto("S-2", "Filtro B")],
        pagination: { page: 2, pageSize: 1, total: 2, totalPages: 2 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: [makeStockItemDto("S-999", "Pastilla Especial")],
        pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
        error: null,
      });

    const { result } = renderHook(() => useInventario("T-1"), {
      wrapper: ({ children }) => <InventarioProvider>{children}</InventarioProvider>,
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.inventario.map((i) => i.id)).toEqual(["S-1"]);
    expect(result.current.hasMore).toBe(true);

    await act(async () => {
      await result.current.loadMore();
    });

    expect(stocksClient.getAll).toHaveBeenNthCalledWith(2, {
      tallerId: "T-1",
      page: 2,
      pageSize: 1,
    });
    expect(result.current.inventario.map((i) => i.id)).toEqual(["S-1", "S-2"]);
    expect(result.current.hasMore).toBe(false);

    let searchRes: unknown[] = [];
    await act(async () => {
      searchRes = await result.current.searchStocks("Pastilla", { tallerId: "T-1" });
    });

    expect(searchRes).toHaveLength(1);
    expect(result.current.inventario.some((i) => i.id === "S-999")).toBe(true);
  });

  it("mapea proveedor_catalogo a proveedorCatalogo y lo preserva en mergeStockItems", async () => {
    const dtoConProveedor = {
      ...makeStockItemDto("S-1", "Filtro A"),
      proveedor_catalogo: {
        proveedor_id: "PROV-1",
        codigo_proveedor: "SKU-PROV-1",
        costo_referencia: 2750,
      },
    };

    vi.mocked(stocksClient.getAll)
      .mockResolvedValueOnce({
        data: [makeStockItemDto("S-1", "Filtro A")],
        pagination: { page: 1, pageSize: STOCKS_PAGE_SIZE, total: 1, totalPages: 1 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: [dtoConProveedor],
        pagination: { page: 1, pageSize: 50, total: 1, totalPages: 1 },
        error: null,
      });

    vi.mocked(stocksClient.getById).mockResolvedValueOnce({
      data: {
        ...makeStockItemDto("S-1", "Filtro A"),
        cantidad: 9,
      } as never,
      error: null,
    });

    const { result } = renderHook(() => useInventario("T-1"), {
      wrapper: ({ children }) => <InventarioProvider>{children}</InventarioProvider>,
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.inventario[0].proveedorCatalogo).toBeUndefined();

    let searchRes: Array<{ id: string; proveedorCatalogo?: unknown }> = [];
    await act(async () => {
      searchRes = await result.current.searchStocks("", { tallerId: "T-1", proveedorId: "PROV-1", pageSize: 50 });
    });

    expect(searchRes[0].proveedorCatalogo).toEqual({
      proveedorId: "PROV-1",
      codigoProveedor: "SKU-PROV-1",
      costoReferencia: 2750,
    });
    expect(result.current.inventario[0].proveedorCatalogo).toEqual({
      proveedorId: "PROV-1",
      codigoProveedor: "SKU-PROV-1",
      costoReferencia: 2750,
    });

    await act(async () => {
      await result.current.getStockById("S-1");
    });

    expect(result.current.inventario[0].stockActual).toBe(9);
    expect(result.current.inventario[0].proveedorCatalogo).toEqual({
      proveedorId: "PROV-1",
      codigoProveedor: "SKU-PROV-1",
      costoReferencia: 2750,
    });
  });
});
