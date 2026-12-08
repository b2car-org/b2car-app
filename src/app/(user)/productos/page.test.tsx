import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ProductosPage from "./page";

const mockPush = vi.fn();
const mockLoadProductos = vi.fn();
let mockSearchParamsTab: string | null = null;
let mockUseProductosOverride: Record<string, unknown> | null = null;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => ({
    get: (key: string) => (key === "tab" ? mockSearchParamsTab : null),
  }),
}));

vi.mock("@/app/components/auth/Can", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/app/providers/TenantProvider", () => ({
  useTenant: () => ({
    talleres: [],
    hasPermission: () => true,
  }),
}));

vi.mock("@/app/providers/ToastProvider", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

vi.mock("@/app/components/ui/TallerSelector", () => ({
  default: () => <div data-testid="taller-selector" />,
}));

vi.mock("@/app/providers/ProductosProvider", () => ({
  PRODUCTOS_PAGE_SIZE: 50,
  useProductos: () =>
    mockUseProductosOverride ?? {
      productos: [
        {
          id: "prod-1",
          codigo: "FIL-01",
          nombre: "Filtro de Aceite",
          precioUnitario: 1000,
          costoUnitario: 500,
          proveedor: "Distribuidora",
          categorias: ["Filtros"],
          showInStock: true,
          stocks: [],
        },
      ],
      categoriasDisponibles: ["Filtros"],
      isLoading: false,
      loadProductos: mockLoadProductos,
      fetchProductos: vi.fn().mockResolvedValue([]),
    },
}));

vi.mock("@/app/providers/ProveedoresProvider", () => ({
  useProveedores: () => ({
    proveedores: [
      {
        id: "prov-1",
        nombre: "Distribuidora Warnes SRL",
      },
    ],
    loading: false,
  }),
}));

vi.mock("@/app/components/ui/ScreenHeader", () => ({
  default: ({ title, subtitle }: { title: string; subtitle: string }) => (
    <div data-testid="screen-header">
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </div>
  ),
}));

vi.mock("@/app/components/proveedores/ProveedoresTabContent", () => ({
  default: () => <div data-testid="proveedores-tab-content">Contenido de Proveedores</div>,
}));

describe("ProductosPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParamsTab = null;
    mockUseProductosOverride = null;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      }
    );
  });

  it("renderiza la pestaña de Productos por defecto con sus controles", () => {
    render(<ProductosPage />);

    expect(screen.getByRole("heading", { name: "Productos" })).toBeInTheDocument();
    expect(screen.getByText("Catálogo de Productos")).toBeInTheDocument();
    expect(screen.getAllByText("Filtro de Aceite").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("proveedores-tab-content")).not.toBeInTheDocument();
  });

  it("renderiza la pestaña de Proveedores cuando el query param tab=proveedores", () => {
    mockSearchParamsTab = "proveedores";
    render(<ProductosPage />);

    expect(screen.getByRole("heading", { name: "Proveedores" })).toBeInTheDocument();
    expect(screen.getByTestId("proveedores-tab-content")).toBeInTheDocument();
    expect(screen.queryByText("Filtro de Aceite")).not.toBeInTheDocument();
  });

  it("abre el importador general desde el ícono junto a la descarga de Excel", () => {
    render(<ProductosPage />);

    const descargar = screen.getByRole("button", { name: "Descargar inventario en Excel" });
    const importar = screen.getByRole("button", { name: "Importar catálogo general" });
    expect(descargar.nextElementSibling).toBe(importar);
    expect(importar).toHaveTextContent(/^$/);
    expect(importar.querySelector("svg.lucide-upload")).toBeInTheDocument();

    fireEvent.click(importar);
    expect(screen.getByRole("dialog", { name: "Importar catálogo general" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Descargar catálogo general" })).toHaveAttribute("href", "/api/catalogo-productos");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockLoadProductos).not.toHaveBeenCalled();
  });

  it("navega a /productos?tab=proveedores al hacer click en la pestaña de Proveedores", () => {
    render(<ProductosPage />);

    fireEvent.click(screen.getByTestId("tab-proveedores"));
    expect(mockPush).toHaveBeenCalledWith("/productos?tab=proveedores");
  });

  it("permite alternar entre vista de Lista (tabla) y Tarjetas", () => {
    render(<ProductosPage />);

    expect(screen.getByTestId("view-toggle-table")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("view-toggle-cards")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("productos-table-container")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("view-toggle-cards"));
    
    expect(screen.getByTestId("view-toggle-cards")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("view-toggle-table")).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("productos-table-container")).not.toBeInTheDocument();
    expect(screen.getByTestId("producto-item-prod-1")).toBeInTheDocument();
  });

  it("muestra total y stats reales del servidor cuando supera los 1000 productos y filtra por estado en backend", () => {
    const mockFetchProductos = vi.fn().mockResolvedValue([]);
    const mockLoadMore = vi.fn();
    mockUseProductosOverride = {
      productos: [
        {
          id: "prod-1",
          codigo: "FIL-01",
          nombre: "Filtro de Aceite",
          precioUnitario: 1000,
          costoUnitario: 500,
          categorias: ["Filtros"],
          talleresConStock: 0,
          showInStock: true,
          stocks: [],
        },
      ],
      categoriasDisponibles: ["Filtros"],
      isLoading: false,
      isLoadingMore: false,
      hasMore: true,
      pagination: { page: 1, pageSize: 50, total: 1450, totalPages: 29 },
      stats: { total: 1450, criticos: 1400, bajos: 20, altos: 10, normales: 20 },
      loadProductos: mockLoadProductos,
      fetchProductos: mockFetchProductos,
      loadMore: mockLoadMore,
    };

    render(<ProductosPage />);

    expect(screen.getByText("1450")).toBeInTheDocument();
    expect(screen.getByText("1400")).toBeInTheDocument();
    expect(screen.getByText("20")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("1 de 1450 productos")).toBeInTheDocument();
    expect(mockFetchProductos).toHaveBeenCalledWith({
      search: undefined,
      categorias: [],
      tallerId: undefined,
      estado: "",
      visibilidad: "inventario",
      page: 1,
      pageSize: 50,
    });

    fireEvent.click(screen.getByText("Sin stock"));
    expect(mockFetchProductos).toHaveBeenLastCalledWith({
      search: undefined,
      categorias: [],
      tallerId: undefined,
      estado: "critico",
      visibilidad: "inventario",
      page: 1,
      pageSize: 50,
    });
  });
});
