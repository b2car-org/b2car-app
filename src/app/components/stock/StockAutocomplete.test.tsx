import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import StockAutocomplete from "./StockAutocomplete";
import type { StockItem } from "@/model/stock";

const mockUseInventario = vi.fn();

vi.mock("@/app/providers/InventarioProvider", () => ({
  useInventario: () => mockUseInventario(),
  useOptionalInventario: () => mockUseInventario(),
}));

function makeStockItem(id: string, nombre: string, codigo: string): StockItem {
  return {
    id,
    productoId: `prod-${id}`,
    tallerId: "tal-1",
    nombre,
    codigo,
    categorias: [],
    stockActual: 8,
    stockDisponible: 8,
    stockReservado: 0,
    stockPendiente: 0,
    stockMinimo: 2,
    stockMaximo: 20,
    costoUnitario: 500,
    precioUnitario: 1000,
    showInStock: true,
    ultimaActualizacion: "",
    historialMovimientos: [],
  };
}

describe("StockAutocomplete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("muestra opciones del inventario, busca en servidor con debounce y pasa el stock en onChange", async () => {
    const searchStocks = vi
      .fn()
      .mockResolvedValue([makeStockItem("stk-88", "Correa Distribución", "COR-88")]);
    const getStockById = vi.fn();

    mockUseInventario.mockReturnValue({
      inventario: [makeStockItem("stk-1", "Filtro Aire", "FIL-01")],
      searchStocks,
      getStockById,
    });

    const onChange = vi.fn();
    render(
      <StockAutocomplete
        tallerId="tal-1"
        proveedorId="prov-1"
        value=""
        onChange={onChange}
        dataTestId="stock-ac"
      />
    );

    const input = screen.getByTestId("stock-ac");
    fireEvent.click(input);
    expect(screen.getByText("Filtro Aire")).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "Correa" } });

    await act(async () => {
      vi.advanceTimersByTime(250);
      await Promise.resolve();
    });

    expect(searchStocks).toHaveBeenCalledWith("Correa", {
      tallerId: "tal-1",
      proveedorId: "prov-1",
      pageSize: 25,
      signal: expect.any(AbortSignal),
    });
    expect(screen.getByText("Correa Distribución")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Correa Distribución"));
    expect(onChange).toHaveBeenCalledWith(
      "stk-88",
      expect.objectContaining({ id: "stk-88", nombre: "Correa Distribución" })
    );
  });

  it("resuelve silenciosamente un stock seleccionado fuera de la primera página", async () => {
    const getStockById = vi
      .fn()
      .mockResolvedValue(makeStockItem("stk-400", "Pastilla Trasera", "PAS-400"));

    mockUseInventario.mockReturnValue({
      inventario: [makeStockItem("stk-1", "Filtro Aire", "FIL-01")],
      searchStocks: vi.fn(),
      getStockById,
    });

    render(
      <StockAutocomplete
        tallerId="tal-1"
        value="stk-400"
        onChange={vi.fn()}
        dataTestId="stock-ac"
      />
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(getStockById).toHaveBeenCalledWith("stk-400", { silent: true });
  });

  it("no falla cuando se renderiza sin InventarioProvider", () => {
    mockUseInventario.mockReturnValue(null);

    render(
      <StockAutocomplete
        tallerId="tal-1"
        value=""
        onChange={vi.fn()}
        options={[{ value: "stk-1", label: "Filtro Aire" }]}
        dataTestId="stock-ac"
      />
    );

    const input = screen.getByTestId("stock-ac");
    fireEvent.click(input);
    expect(screen.getByText("Filtro Aire")).toBeInTheDocument();
  });
});
