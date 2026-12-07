import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { renderWithProviders as render } from "@/tests/testUtils";
import ProveedorProductosTab from "./ProveedorProductosTab";
import { proveedoresClient } from "@/clients/proveedores/proveedoresClient";

vi.mock("@/clients/proveedores/proveedoresClient", () => ({
  proveedoresClient: {
    getProductos: vi.fn(),
    desvincularProducto: vi.fn(),
  },
}));

vi.mock("@/app/providers/ModalMessageProvider", () => ({
  useModalMessage: () => ({
    confirm: vi.fn(),
    alert: vi.fn(),
  }),
}));

vi.mock("@/app/providers/ToastProvider", () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

vi.mock("./ProveedorProductoModal", () => ({
  default: () => null,
}));

const mockProductos = [
  {
    id: "pp-1",
    producto_id: "prod-1",
    proveedor_id: "prov-1",
    producto_nombre: "Filtro de Aceite Blindado PH6017A",
    producto_codigo: "FLT-6017",
    codigo_proveedor: "FLT-6017",
    producto_categoria: "Filtros",
    costo_referencia: 2200,
    producto_precio_venta: 3800,
    es_predeterminado: true,
    stock_actual: 22,
    created_at: "2026-10-21T12:00:00Z",
  },
  {
    id: "pp-2",
    producto_id: "prod-2",
    proveedor_id: "prov-1",
    producto_nombre: "Kit Correa de Distribución",
    producto_codigo: "KTT-GAT-90",
    codigo_proveedor: "KTT-GAT-90",
    producto_categoria: "Motor",
    costo_referencia: 34000,
    producto_precio_venta: 52000,
    es_predeterminado: false,
    stock_actual: 0,
    created_at: "2026-10-05T10:00:00Z",
  },
];

describe("ProveedorProductosTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("renderiza la tabla con columnas del mockup y productos vinculados", async () => {
    vi.mocked(proveedoresClient.getProductos).mockResolvedValue({
      data: mockProductos,
      error: null,
    });

    const onComprar = vi.fn();

    render(
      <ProveedorProductosTab
        proveedorId="prov-1"
        proveedorNombre="B2CAR"
        onComprarProducto={onComprar}
      />
    );

    // Esperar a que se carguen los datos
    await waitFor(() => {
      expect(screen.getByText("Filtro de Aceite Blindado PH6017A")).toBeInTheDocument();
    });

    // Columnas
    expect(screen.getByText("PRODUCTO")).toBeInTheDocument();
    expect(screen.getByText("STOCK ACTUAL")).toBeInTheDocument();
    expect(screen.getByText("PRECIO COSTO")).toBeInTheDocument();
    expect(screen.getByText("VENTA SUGERIDA")).toBeInTheDocument();
    expect(screen.queryByText("ÚLTIMA COMPRA")).not.toBeInTheDocument();
    expect(screen.queryByText("ENTREGA")).not.toBeInTheDocument();
    expect(screen.getByText("ACCIÓN")).toBeInTheDocument();
    const descargar = screen.getByRole("button", { name: "Descargar listado" });
    const importar = screen.getByRole("button", { name: "Importar listado" });
    expect(descargar.nextElementSibling).toBe(importar);
    expect(descargar).toHaveTextContent(/^$/);
    expect(importar).toHaveTextContent(/^$/);
    const clickDescarga = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(descargar);
    expect(clickDescarga).toHaveBeenCalledOnce();
    expect(clickDescarga.mock.contexts[0]).toHaveAttribute("href", "/api/catalogo-productos?proveedorId=prov-1");
    expect(clickDescarga.mock.contexts[0]).toHaveAttribute("download");
    fireEvent.click(importar);
    const importador = screen.getByRole("dialog", { name: "Importar listado de B2CAR" });
    expect(within(importador).queryByRole("link", { name: "Descargar listado" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));

    // Valores calculados
    expect(screen.getByText(/\+73% margen/)).toBeInTheDocument();
    expect(screen.getByText("22 un")).toBeInTheDocument();
    expect(screen.getByText("0 un")).toBeInTheDocument();

    // Acción Pedir
    const pedirButtons = screen.getAllByRole("button", { name: /pedir/i });
    expect(pedirButtons).toHaveLength(2);

    fireEvent.click(pedirButtons[0]);
    expect(onComprar).toHaveBeenCalledWith("prod-1", "Filtro de Aceite Blindado PH6017A");
  });

  it("muestra guion y no calcula margen ni venta cuando el producto no tiene precio de venta", async () => {
    vi.mocked(proveedoresClient.getProductos).mockResolvedValue({
      data: [{ ...mockProductos[0], producto_precio_venta: undefined }],
      error: null,
    });

    render(<ProveedorProductosTab proveedorId="prov-1" proveedorNombre="B2CAR" />);

    await waitFor(() => {
      expect(screen.getByText("Filtro de Aceite Blindado PH6017A")).toBeInTheDocument();
    });

    // Costo 2200 con 70% de margen por defecto daría 3.740: no debe aparecer
    expect(screen.queryByText(/3\.?740/)).not.toBeInTheDocument();
    expect(screen.queryByText(/margen/)).not.toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(1);
  });

  it("espera el debounce y muestra los resultados del servidor desde la primera página", async () => {
    vi.useFakeTimers();
    const getProductos = vi.mocked(proveedoresClient.getProductos);
    getProductos
      .mockResolvedValueOnce({ data: [mockProductos[0]], error: null })
      .mockResolvedValueOnce({ data: [mockProductos[1]], error: null })
      .mockResolvedValueOnce({ data: [], error: null });

    render(<ProveedorProductosTab proveedorId="prov-1" proveedorNombre="B2CAR" />);
    await act(async () => {});
    expect(screen.getByText(mockProductos[0].producto_nombre)).toBeInTheDocument();

    const searchInput = screen.getByTestId("proveedor-productos-search");
    fireEvent.change(searchInput, { target: { value: "90" } });
    act(() => vi.advanceTimersByTime(200));
    fireEvent.change(searchInput, { target: { value: "  9007 " } });
    act(() => vi.advanceTimersByTime(249));
    expect(getProductos).toHaveBeenCalledTimes(1);

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(getProductos).toHaveBeenLastCalledWith("prov-1", expect.objectContaining({ search: "9007", page: 1, pageSize: 50 }));
    expect(screen.getByText(mockProductos[1].producto_nombre)).toBeInTheDocument();
    expect(screen.queryByText(mockProductos[0].producto_nombre)).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "sin coincidencias" } });
    await act(() => vi.advanceTimersByTimeAsync(250));
    expect(screen.getByText("No se encontraron productos para esta búsqueda.")).toBeInTheDocument();
    expect(searchInput).toBeInTheDocument();
  });

  it("agrega al hacer scroll la siguiente página de la búsqueda activa", async () => {
    vi.useFakeTimers();
    const intersect = { current: () => {} };
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: IntersectionObserverCallback) {
        intersect.current = () => callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      }
      observe() {}
      disconnect() {}
    });
    const getProductos = vi.mocked(proveedoresClient.getProductos);
    getProductos
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [mockProductos[0]], page: { hasMore: true }, error: null })
      .mockResolvedValueOnce({ data: [mockProductos[1]], page: { hasMore: false }, error: null });

    render(<ProveedorProductosTab proveedorId="prov-1" proveedorNombre="B2CAR" />);
    await act(async () => {});
    fireEvent.change(screen.getByTestId("proveedor-productos-search"), { target: { value: "abc" } });
    await act(() => vi.advanceTimersByTimeAsync(250));
    expect(screen.getByTestId("scroll-page-sentinel")).toBeInTheDocument();

    await act(async () => {
      intersect.current();
      intersect.current();
    });
    expect(getProductos).toHaveBeenCalledTimes(3);
    expect(getProductos).toHaveBeenLastCalledWith("prov-1", expect.objectContaining({ search: "abc", page: 2 }));
    expect(screen.getByText(mockProductos[0].producto_nombre)).toBeInTheDocument();
    expect(screen.getByText(mockProductos[1].producto_nombre)).toBeInTheDocument();
    expect(screen.queryByTestId("scroll-page-sentinel")).not.toBeInTheDocument();
  });

  it("descarta una búsqueda pendiente al limpiar el input", async () => {
    vi.useFakeTimers();
    const getProductos = vi.mocked(proveedoresClient.getProductos);
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof proveedoresClient.getProductos>>>();
    getProductos
      .mockResolvedValueOnce({ data: [mockProductos[0]], error: null })
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce({ data: [mockProductos[0]], error: null });

    render(<ProveedorProductosTab proveedorId="prov-1" proveedorNombre="B2CAR" />);
    const searchInput = screen.getByTestId("proveedor-productos-search");
    await act(async () => {});
    fireEvent.change(searchInput, { target: { value: "correa" } });
    await act(() => vi.advanceTimersByTimeAsync(250));
    const previousSignal = getProductos.mock.calls[1][1]?.signal;

    fireEvent.change(searchInput, { target: { value: "" } });
    expect(previousSignal?.aborted).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(250));
    expect(getProductos).toHaveBeenLastCalledWith("prov-1", expect.objectContaining({ search: "", page: 1 }));
    await act(async () => pending.resolve({ data: [mockProductos[1]], error: null }));
    expect(screen.getByText(mockProductos[0].producto_nombre)).toBeInTheDocument();
    expect(screen.queryByText(mockProductos[1].producto_nombre)).not.toBeInTheDocument();
  });

  it("permite cambiar a la vista de tarjetas con el toggle y ejecutar acciones", async () => {
    vi.mocked(proveedoresClient.getProductos).mockResolvedValue({
      data: mockProductos,
      error: null,
    });

    const onComprar = vi.fn();

    render(
      <ProveedorProductosTab
        proveedorId="prov-1"
        proveedorNombre="B2CAR"
        onComprarProducto={onComprar}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Filtro de Aceite Blindado PH6017A")).toBeInTheDocument();
    });

    // Por defecto está en tabla
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByTestId("proveedor-producto-card-prod-1")).not.toBeInTheDocument();

    // Cambiar a vista de tarjetas
    const cardsToggle = screen.getByTestId("view-toggle-cards");
    fireEvent.click(cardsToggle);

    // Ahora la tabla desaparece y aparecen las cards
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const cardProd1 = screen.getByTestId("proveedor-producto-card-prod-1");
    expect(cardProd1).toBeInTheDocument();

    // Verificamos elementos dentro de la tarjeta
    expect(cardProd1).toHaveTextContent("Filtro de Aceite Blindado PH6017A");
    expect(cardProd1).toHaveTextContent("FLT-6017");
    expect(cardProd1).toHaveTextContent("Stock: 22 un");
    expect(cardProd1).toHaveTextContent("Costo ref.");
    expect(cardProd1).toHaveTextContent("$2.200");
    expect(cardProd1).toHaveTextContent("Venta: $3.800");
    expect(cardProd1).not.toHaveTextContent("Predeterminado");

    // Click en botón Pedir de la tarjeta
    const cardPedirBtn = screen.getByTestId("card-comprar-producto-prod-1");
    fireEvent.click(cardPedirBtn);
    expect(onComprar).toHaveBeenCalledWith("prod-1", "Filtro de Aceite Blindado PH6017A");

    // Cambiar de nuevo a tabla
    const tableToggle = screen.getByTestId("view-toggle-table");
    fireEvent.click(tableToggle);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByTestId("proveedor-producto-card-prod-1")).not.toBeInTheDocument();
  });
});
