import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { PRODUCTOS_PAGE_SIZE, ProductosProvider, useProductos } from "./ProductosProvider";

vi.mock("@/clients/productosClient", async () => {
  const actual = await vi.importActual<typeof import("@/clients/productosClient")>("@/clients/productosClient");
  return {
    ...actual,
    productosClient: {
      ...actual.productosClient,
      getAll: vi.fn(),
      getById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };
});

import { productosClient } from "@/clients/productosClient";

function makeProductoDto(id: string, nombre: string) {
  return {
    id,
    codigo: `COD-${id}`,
    nombre,
    marca: null,
    modelo: null,
    descripcion: null,
    precio_unitario: 1500,
    costo_unitario: 900,
    categorias: ["Filtros"],
    show_in_stock: true,
    talleresConStock: 0,
    stocks: [],
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

describe("ProductosProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(productosClient.getAll).mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: PRODUCTOS_PAGE_SIZE, total: 0, totalPages: 0 },
      stats: { total: 0, criticos: 0, bajos: 0, altos: 0, normales: 0 },
      error: null,
    });
  });

  it("pagina productos, conserva stats globales y recarga con los últimos filtros", async () => {
    vi.mocked(productosClient.getAll)
      .mockResolvedValueOnce({
        data: [makeProductoDto("p-init", "Inicial")],
        pagination: { page: 1, pageSize: 50, total: 1, totalPages: 1 },
        stats: { total: 1, criticos: 1, bajos: 0, altos: 0, normales: 0 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: [makeProductoDto("p-1", "Filtro 1")],
        pagination: { page: 1, pageSize: 1, total: 1200, totalPages: 1200 },
        stats: { total: 1400, criticos: 1200, bajos: 50, altos: 20, normales: 130 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: [makeProductoDto("p-2", "Filtro 2")],
        pagination: { page: 2, pageSize: 1, total: 1200, totalPages: 1200 },
        stats: { total: 1400, criticos: 1200, bajos: 50, altos: 20, normales: 130 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: [makeProductoDto("p-1", "Filtro 1")],
        pagination: { page: 1, pageSize: 50, total: 1200, totalPages: 24 },
        stats: { total: 1400, criticos: 1200, bajos: 50, altos: 20, normales: 130 },
        error: null,
      });

    const { result } = renderHook(() => useProductos(), {
      wrapper: ({ children }) => <ProductosProvider>{children}</ProductosProvider>,
    });

    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      await result.current.fetchProductos({
        search: "filtro",
        estado: "critico",
        visibilidad: "inventario",
        page: 1,
        pageSize: 1,
      });
    });

    expect(result.current.productos.map((p) => p.id)).toEqual(["p-1"]);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.stats).toEqual({
      total: 1400,
      criticos: 1200,
      bajos: 50,
      altos: 20,
      normales: 130,
    });

    await act(async () => {
      await result.current.loadMore();
    });

    expect(result.current.productos.map((p) => p.id)).toEqual(["p-1", "p-2"]);

    await act(async () => {
      await result.current.loadProductos();
    });

    expect(productosClient.getAll).toHaveBeenLastCalledWith(
      expect.objectContaining({
        search: "filtro",
        estado: "critico",
        visibilidad: "inventario",
        page: 1,
        pageSize: PRODUCTOS_PAGE_SIZE,
      })
    );
  });

  it("searchProductos busca en todo el catálogo sin pisar el estado de la lista principal", async () => {
    vi.mocked(productosClient.getAll)
      .mockResolvedValueOnce({
        data: [makeProductoDto("p-1", "Aceite")],
        pagination: { page: 1, pageSize: 50, total: 1, totalPages: 1 },
        stats: { total: 1, criticos: 1, bajos: 0, altos: 0, normales: 0 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: [makeProductoDto("p-999", "Bujía Iridium")],
        pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
        stats: { total: 1, criticos: 1, bajos: 0, altos: 0, normales: 0 },
        error: null,
      });

    const { result } = renderHook(() => useProductos(), {
      wrapper: ({ children }) => <ProductosProvider>{children}</ProductosProvider>,
    });

    await act(async () => {
      await Promise.resolve();
    });

    let found: unknown[] = [];
    await act(async () => {
      found = await result.current.searchProductos("Bujía");
    });

    expect(found).toHaveLength(1);
    expect(result.current.productos.map((p) => p.id)).toEqual(["p-1"]);
  });
});
