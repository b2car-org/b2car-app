import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import ProductoAutocomplete from "./ProductoAutocomplete";
import type { Producto } from "@/app/providers/ProductosProvider";

const mockUseProductos = vi.fn();

vi.mock("@/app/providers/ProductosProvider", () => ({
  useProductos: () => mockUseProductos(),
  useOptionalProductos: () => mockUseProductos(),
}));

function makeProducto(id: string, nombre: string, codigo: string): Producto {
  return {
    id,
    nombre,
    codigo,
    categorias: [],
    talleresConStock: 0,
    precioUnitario: 1000,
    costoUnitario: 500,
    showInStock: true,
    stocks: [],
  };
}

describe("ProductoAutocomplete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("muestra opciones iniciales, busca en servidor con debounce y pasa el producto en onChange", async () => {
    const searchProductos = vi
      .fn()
      .mockResolvedValue([makeProducto("p-99", "Bujía Iridium", "BUJ-99")]);
    const getProductoById = vi.fn();
    mockUseProductos.mockReturnValue({
      productos: [makeProducto("p-1", "Filtro Aceite", "FIL-01")],
      searchProductos,
      getProductoById,
    });

    const onChange = vi.fn();
    render(
      <ProductoAutocomplete
        value=""
        onChange={onChange}
        dataTestId="producto-ac"
      />
    );

    const input = screen.getByTestId("producto-ac");
    fireEvent.click(input);
    expect(screen.getByText("Filtro Aceite")).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "Bujía" } });

    await act(async () => {
      vi.advanceTimersByTime(250);
      await Promise.resolve();
    });

    expect(searchProductos).toHaveBeenCalledWith("Bujía", {
      pageSize: 25,
      signal: expect.any(AbortSignal),
    });
    expect(screen.getByText("Bujía Iridium")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Bujía Iridium"));
    expect(onChange).toHaveBeenCalledWith(
      "p-99",
      expect.objectContaining({ id: "p-99", nombre: "Bujía Iridium" })
    );
  });

  it("resuelve silenciosamente el producto seleccionado si no está en la primera página", async () => {
    const resolved = makeProducto("p-500", "Amortiguador Trasero", "AMO-500");
    const getProductoById = vi.fn().mockResolvedValue({ producto: resolved, stocks: [] });

    mockUseProductos.mockReturnValue({
      productos: [makeProducto("p-1", "Filtro Aceite", "FIL-01")],
      searchProductos: vi.fn(),
      getProductoById,
    });

    render(
      <ProductoAutocomplete
        value="p-500"
        onChange={vi.fn()}
        dataTestId="producto-ac"
      />
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(getProductoById).toHaveBeenCalledWith("p-500", { silent: true });
    expect(screen.getByTestId("producto-ac")).toHaveValue("Amortiguador Trasero");
  });

  it("no falla cuando se renderiza sin ProductosProvider", () => {
    mockUseProductos.mockReturnValue(null);

    render(
      <ProductoAutocomplete
        value=""
        onChange={vi.fn()}
        prependOptions={[{ value: "p-1", label: "Filtro Aceite" }]}
        dataTestId="producto-ac"
      />
    );

    const input = screen.getByTestId("producto-ac");
    fireEvent.click(input);
    expect(screen.getByText("Filtro Aceite")).toBeInTheDocument();
  });
});
