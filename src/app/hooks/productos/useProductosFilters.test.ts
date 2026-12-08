import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getProductoStockSummary, useProductosFilters } from "./useProductosFilters";
import { createProducto } from "@/tests/factories";
import type { StockRegistro } from "@/app/providers/ProductosProvider";

function stock(overrides: Partial<StockRegistro>): StockRegistro {
  return {
    id: "STK-1",
    productoId: "PROD-1",
    tallerId: "TAL-1",
    stockActual: 10,
    stockMinimo: 2,
    stockMaximo: 20,
    ultimaActualizacion: "",
    historialMovimientos: [],
    ...overrides,
  };
}

describe("useProductosFilters", () => {
  it("inicializa filtros por defecto y actualiza búsqueda y filtros", () => {
    const { result } = renderHook(() => useProductosFilters());

    expect(result.current.search).toBe("");
    expect(result.current.filters).toEqual({
      categorias: [],
      estado: "",
      visibilidad: "inventario",
    });

    act(() => {
      result.current.setSearch("filtro");
      result.current.applyFilters({
        categorias: ["Filtros"],
        estado: "bajo",
        visibilidad: "todos",
      });
    });

    expect(result.current.search).toBe("filtro");
    expect(result.current.filters).toEqual({
      categorias: ["Filtros"],
      estado: "bajo",
      visibilidad: "todos",
    });
  });
});

describe("getProductoStockSummary", () => {
  it("calcula total y peor estado del producto", () => {
    const producto = createProducto({
      stocks: [
        stock({ id: "critico", stockActual: 0 }),
        stock({ id: "normal", tallerId: "TAL-2", stockActual: 8, stockMinimo: 2, stockMaximo: 20 }),
      ],
    });

    expect(getProductoStockSummary(producto)).toEqual({
      stockTotal: 8,
      talleresConStock: 2,
      worstStatus: "critico",
    });
  });

  it("ignora un stock sin máximo al calcular exceso entre talleres", () => {
    const producto = createProducto({
      stocks: [
        stock({ id: "sin-maximo", stockActual: 25, stockMinimo: 0, stockMaximo: 0 }),
        stock({ id: "configurado", tallerId: "TAL-2", stockActual: 8, stockMinimo: 2, stockMaximo: 10 }),
      ],
    });

    expect(getProductoStockSummary(producto).worstStatus).toBe("normal");
  });

  it("calcula el peor estado a partir de disponible - reservado + pendiente", () => {
    const producto = createProducto({
      stocks: [
        // Físico 10, pero disponible 1, reservado 1, pendiente 0 => cuenta 0 => critico
        stock({
          id: "critico-por-reserva",
          stockActual: 10,
          stockDisponible: 1,
          stockReservado: 1,
          stockPendiente: 0,
          stockMinimo: 2,
          stockMaximo: 20,
        }),
      ],
    });

    expect(getProductoStockSummary(producto).worstStatus).toBe("critico");
  });
});
