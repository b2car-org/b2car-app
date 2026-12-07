import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProductosProvider } from "@/app/providers/ProductosProvider";
import ProductoCreateModal from "./ProductoCreateModal";

const fetchMock = vi.fn<typeof fetch>();

vi.mock("@/app/providers/ToastProvider", () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

describe("ProductoCreateModal", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (_url, init) => Response.json({
      data: init?.method === "POST" ? { id: "producto-1", codigo: "ACE-1", nombre: "Aceite" } : [],
    }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("permite crear con nombre y código y omite marca y modelo vacíos", async () => {
    render(
      <ProductosProvider>
        <ProductoCreateModal open categoriasDisponibles={[]} onClose={vi.fn()} />
      </ProductosProvider>
    );

    const submit = screen.getByTestId("modal-submit");
    expect(submit).toBeDisabled();

    await userEvent.type(screen.getByPlaceholderText("Ej: Aceite Motor 10W40 Sintético"), "Aceite");
    await userEvent.type(screen.getByPlaceholderText("Ej: ACE-10W40-SIN"), "ACE-1");

    expect(submit).not.toBeDisabled();
    await userEvent.click(submit);
    expect(fetchMock).toHaveBeenCalledWith("/api/productos", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ codigo: "ACE-1", nombre: "Aceite", precio_unitario: 0, costo_unitario: 0, categorias: [] }),
    }));
  });

  it("envía marca y modelo al crear el producto", async () => {
    render(
      <ProductosProvider>
        <ProductoCreateModal open categoriasDisponibles={[]} onClose={vi.fn()} />
      </ProductosProvider>
    );

    await userEvent.type(screen.getByPlaceholderText("Ej: Aceite Motor 10W40 Sintético"), "Aceite");
    await userEvent.type(screen.getByPlaceholderText("Ej: ACE-10W40-SIN"), "ACE-1");
    await userEvent.type(screen.getByRole("textbox", { name: "Marca" }), " Motul ");
    await userEvent.type(screen.getByRole("textbox", { name: "Modelo" }), " 8100 ");
    await userEvent.click(screen.getByTestId("modal-submit"));

    const request = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(request?.[0]).toBe("/api/productos");
    expect(JSON.parse(String(request?.[1]?.body))).toMatchObject({ marca: "Motul", modelo: "8100" });
  });
});

