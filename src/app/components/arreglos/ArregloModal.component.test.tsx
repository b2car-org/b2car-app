import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import ArregloModal from "./ArregloModal";
import type { Arreglo } from "@/model/types";
import { Permission, type PermissionValue } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  fetchById: vi.fn(),
  cobrar: vi.fn(),
  anularCobro: vi.fn(),
  hasPermission: vi.fn(),
  confirm: vi.fn(),
  successToast: vi.fn(),
  errorToast: vi.fn(),
}));

vi.mock("@/app/providers/VehiculosProvider", () => ({
  useVehiculos: () => ({
    vehiculos: [{ id: "veh-1", patente: "ABC123", marca: "Ford", modelo: "Fiesta", cliente_id: "c1" }],
    fetchAll: vi.fn(),
    searchVehiculos: vi.fn().mockResolvedValue([]),
    getVehiculoById: vi.fn().mockResolvedValue(null),
  }),
}));

vi.mock("@/app/providers/ClientesProvider", () => ({
  useClientes: () => ({
    clientes: [{ id: "c1", nombre: "Cliente Test", tipo_cliente: "particular" }],
    loading: false,
    searchClientes: vi.fn().mockResolvedValue([]),
    getClienteById: vi.fn().mockResolvedValue(null),
  }),
}));

vi.mock("@/app/providers/ArreglosProvider", () => ({
  useArreglos: () => ({
    create: mocks.create,
    update: mocks.update,
    fetchById: mocks.fetchById,
    cobrar: mocks.cobrar,
    anularCobro: mocks.anularCobro,
  }),
}));

vi.mock("@/app/providers/CuentasFinancierasProvider", () => ({
  useCuentasFinancieras: () => ({
    loading: false,
    createCuenta: vi.fn(),
    cuentaFavorita: { id: "cuenta-1", nombre: "Caja del taller" },
  }),
}));

vi.mock("@/app/providers/TenantProvider", () => ({
  useTenant: () => ({
    tallerSeleccionadoId: "taller-1",
    hasPermission: mocks.hasPermission,
  }),
}));

vi.mock("@/app/providers/InventarioProvider", () => ({
  useInventario: () => ({
    inventario: [],
    isLoading: false,
    loadInventarioByTaller: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock("@/app/providers/ModalMessageProvider", () => ({
  useModalMessage: () => ({
    confirm: mocks.confirm,
    alert: vi.fn(),
  }),
}));

vi.mock("@/app/providers/ToastProvider", () => ({
  useToast: () => ({
    success: mocks.successToast,
    error: mocks.errorToast,
  }),
}));

vi.mock("@/app/providers/CategoriasArregloProvider", () => ({
  useCategoriasArreglo: () => ({ categorias: [], isLoading: false }),
}));

vi.mock("@/app/providers/EmpleadosProvider", () => ({
  useEmpleados: () => ({ empleados: [], isLoading: false }),
}));

describe("ArregloModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hasPermission.mockReturnValue(true);
  });

  it("guarda el estado y el kilometraje al editar un arreglo facturado y totalmente pagado", async () => {
    const initial = {
      id: "arr-1",
      estado: "TERMINADO",
      fecha: "2026-10-13T10:00:00Z",
      kilometraje_leido: 50000,
      combustible_leido: 50,
      observaciones: "Test",
      precio_final: 10000,
      total_cobrado: 10000,
      esta_pago: true,
      precios_incluyen_iva: true,
      es_facturable: true,
      factura_electronica: { estado: "AUTORIZADA" },
    } as Arreglo;
    const recargado = { ...initial, observaciones: "Observaciones actualizadas desde otra sesión" };
    const cambios = { estado: "EN_PROGRESO", kilometraje_leido: 51000 } as const;
    const actualizado = { ...recargado, ...cambios };
    mocks.update.mockResolvedValueOnce(actualizado);
    const onSubmitSuccess = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <ArregloModal
        open
        vehiculoId="veh-1"
        initial={initial}
        onClose={onClose}
        onSubmitSuccess={onSubmitSuccess}
      />
    );

    expect(screen.getByTestId("toggle-iva")).toBeDisabled();
    fireEvent.click(screen.getByTestId("arreglo-estado-badge"));
    fireEvent.click(screen.getByTestId("arreglo-estado-option-EN_PROGRESO"));
    expect(screen.queryByTestId("arreglo-cuenta-financiera")).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("123456"), { target: { value: "51000" } });
    rerender(
      <ArregloModal
        open
        vehiculoId="veh-1"
        initial={recargado}
        onClose={onClose}
        onSubmitSuccess={onSubmitSuccess}
      />
    );
    const guardar = screen.getByRole("button", { name: "Guardar cambios" });
    expect(guardar).toBeEnabled();
    fireEvent.click(guardar);

    await waitFor(() => expect(onSubmitSuccess).toHaveBeenCalledWith(actualizado));
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith("arr-1", cambios);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("muestra fecha y switches bloqueados y guarda los campos habilitados", async () => {
    const initial = {
      id: "arr-1",
      estado: "EN_PROGRESO",
      fecha: "2026-10-13T10:00:00Z",
      kilometraje_leido: 50000,
      combustible_leido: 50,
      precio_final: 10000,
      precios_incluyen_iva: false,
      es_facturable: false,
      observaciones: "Test",
    } as Arreglo;
    const cambios = {
      estado: "TERMINADO",
      kilometraje_leido: 51000,
      combustible_leido: 75,
      observaciones: "Service completado",
    };
    mocks.update.mockResolvedValueOnce({ ...initial, ...cambios });

    render(<ArregloModal open vehiculoId="veh-1" initial={initial} onClose={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Elegir fecha del arreglo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Elegir fecha del arreglo" })).toHaveTextContent("13/10/2026");
    expect(screen.getByTestId("toggle-iva")).toBeDisabled();
    expect(screen.getByTestId("toggle-iva")).toHaveAttribute("aria-checked", "true");
    const facturable = screen.getByRole("switch", { name: "Arreglo facturable" });
    expect(facturable).toBeDisabled();
    expect(facturable).toHaveAttribute("aria-checked", "false");

    fireEvent.click(screen.getByTestId("arreglo-estado-badge"));
    fireEvent.click(screen.getByTestId("arreglo-estado-option-TERMINADO"));
    fireEvent.change(screen.getByPlaceholderText("123456"), { target: { value: "51000" } });
    fireEvent.change(screen.getByTestId("arreglo-combustible"), { target: { value: "75" } });
    fireEvent.change(screen.getByTestId("arreglo-observaciones"), { target: { value: "Service completado" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(mocks.update).toHaveBeenCalledExactlyOnceWith("arr-1", cambios));
  });

  it("permite cobrar y anular desde la edición conservando el kilometraje en edición", async () => {
    const initial = {
      id: "arr-1", estado: "TERMINADO", fecha: "2026-10-13T10:00:00Z",
      kilometraje_leido: 50000, precio_final: 10000, total_cobrado: 0, esta_pago: false,
    } as Arreglo;
    const pagado = { ...initial, total_cobrado: 10000, esta_pago: true };
    const cobro = {
      id: "cobro-1", operacion_id: "op-cobro-1", importe: 10000,
      cuenta_nombre: "Caja del taller", fecha: initial.fecha,
    };
    mocks.fetchById
      .mockResolvedValueOnce({ arreglo: initial, cobros: [] })
      .mockResolvedValueOnce({ arreglo: pagado, cobros: [cobro] })
      .mockResolvedValueOnce({ arreglo: initial, cobros: [] });
    mocks.cobrar.mockResolvedValueOnce(pagado);
    mocks.confirm.mockResolvedValueOnce(true);
    mocks.anularCobro.mockResolvedValueOnce(initial);
    const onPagoUpdated = vi.fn();
    render(
      <ArregloModal
        open
        vehiculoId="veh-1"
        initial={initial}
        onClose={vi.fn()}
        onPagoUpdated={onPagoUpdated}
      />,
    );
    fireEvent.change(screen.getByPlaceholderText("123456"), { target: { value: "51000" } });
    fireEvent.click(screen.getByTestId("arreglo-pago-badge"));
    expect(screen.getByRole("dialog", { name: "Gestión de cobros" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Editar arreglo" })).not.toBeInTheDocument();
    const cobrar = await screen.findByRole("button", { name: /Cobrar/ });
    fireEvent.click(cobrar);
    await waitFor(() => expect(onPagoUpdated).toHaveBeenCalledWith(pagado));
    expect(mocks.cobrar).toHaveBeenCalledWith("arr-1", expect.objectContaining({
      cuenta_financiera_id: "cuenta-1", monto: 10000,
    }));
    expect(screen.getByTestId("arreglo-pago-badge")).toHaveTextContent("Pagado");
    expect(screen.getByPlaceholderText("123456")).toHaveValue("51000");

    fireEvent.click(screen.getByTestId("arreglo-pago-badge"));
    fireEvent.click(await screen.findByTestId("cobros-historial-toggle"));
    fireEvent.click(await screen.findByTestId("btn-anular-cobro-op-cobro-1"));
    await waitFor(() => expect(onPagoUpdated).toHaveBeenLastCalledWith(initial));
    expect(mocks.anularCobro).toHaveBeenCalledWith("arr-1", "op-cobro-1");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByTestId("arreglo-pago-badge")).toHaveTextContent("Pago pendiente");
    expect(screen.getByPlaceholderText("123456")).toHaveValue("51000");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("muestra el pago en modo lectura sin permiso de cobro", () => {
    mocks.hasPermission.mockImplementation((permission: PermissionValue) => permission !== Permission.ArreglosCobrosRegister);
    const initial = {
      id: "arr-1", estado: "TERMINADO", fecha: "2026-10-13T10:00:00Z",
      precio_final: 10000, total_cobrado: 10000, esta_pago: true,
    } as Arreglo;
    render(<ArregloModal open vehiculoId="veh-1" initial={initial} onClose={vi.fn()} />);
    expect(screen.getByTestId("arreglo-pago-badge")).toHaveTextContent("Pagado");
    expect(screen.getByTestId("arreglo-pago-badge").tagName).not.toBe("BUTTON");
    expect(screen.queryByRole("dialog", { name: "Gestión de cobros" })).not.toBeInTheDocument();
  });


  it("renderiza el buscador de vehículo al abrir el modal para crear arreglo sin vehiculoId", () => {
    render(
      <ArregloModal
        open={true}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId("arreglo-vehiculo-autocomplete")).toBeInTheDocument();
  });

  it("al crear un arreglo con descuento en una línea, el modal actualiza el total y envía precio_final con descuento", async () => {
    mocks.create.mockResolvedValue({
      id: "arr-created",
      precio_final: 8000,
      esta_pago: false,
    });
    mocks.confirm.mockResolvedValue(false);

    const onClose = vi.fn();

    render(
      <ArregloModal
        open={true}
        vehiculoId="veh-1"
        onClose={onClose}
      />
    );

    // Agregar un servicio con descuento
    fireEvent.click(screen.getByRole("button", { name: /agregar mano de obra/i }));

    fireEvent.change(screen.getByLabelText("Descripción"), { target: { value: "Alineación y balanceo" } });
    fireEvent.change(screen.getByLabelText("Precio venta"), { target: { value: "10000" } });
    fireEvent.change(screen.getByLabelText("Descuento"), { target: { value: "2000" } });

    fireEvent.click(screen.getByRole("button", { name: "agregar servicio" }));

    // El total del modal debe mostrar $8.000 (y desglose con Subtotal y Descuento)
    expect(screen.getByText(/Subtotal:\s*\$10\.000/)).toBeInTheDocument();
    expect(screen.getByText(/Descuento(?:\s*\(20%\))?:\s*-\$2\.000/)).toBeInTheDocument();
    expect(screen.getAllByText("$8.000").length).toBeGreaterThanOrEqual(2);

    // Guardar (crear arreglo)
    const submitBtn = screen.getByRole("button", { name: "Crear" });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mocks.create).toHaveBeenCalledTimes(1);
    });

    // Debe enviar precio_final: 8000 (no 10000)
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        precio_final: 8000,
        detalles: [
          expect.objectContaining({
            descripcion: "Alineación y balanceo",
            descuento: 2000,
          }),
        ],
      })
    );
  });
});
