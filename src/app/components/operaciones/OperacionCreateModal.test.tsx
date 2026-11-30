import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders as render, runPendingPromises } from "@/tests/testUtils";
import { comprobantesRecibidosClient } from "@/clients/comprobantesRecibidosClient";
import { productoCompraClient } from "@/clients/productoCompraClient";
import type { ProductoCompraPreparado } from "@/app/api/operaciones/producto-compra/contracts";
import OperacionCreateModal from "./OperacionCreateModal";
import OperacionEditGastoModal from "./OperacionEditGastoModal";

vi.mock("@/clients/comprobantesRecibidosClient", () => ({
  comprobantesRecibidosClient: { create: vi.fn(), listByOperacion: vi.fn(), crearTurnoVencimiento: vi.fn() },
}));
vi.mock("@/clients/productoCompraClient", () => ({
  productoCompraClient: { buscar: vi.fn(), preparar: vi.fn() },
}));

const productoPreparado: ProductoCompraPreparado = {
  stockId: "S-NUEVO",
  productoId: "P-NUEVO",
  nombre: "Filtro de aceite",
  codigo: "FO-340",
  codigoProveedor: null,
  costoReferencia: 0,
  costoUnitario: 0,
  precioUnitario: 0,
  ivaAlicuotaId: 5,
  stockActual: 0,
  stockReservado: 0,
  stockPendiente: 0,
};

const mockInventario: unknown[] = [];
const mockInventarioApi = {
  inventario: mockInventario,
  isLoading: false,
  loadInventarioByTaller: vi.fn(),
  getStockById: vi.fn(),
  upsertStock: vi.fn(),
  updateStock: vi.fn(),
  removeStock: vi.fn(),
  tallerId: null,
};

const mockCrearGasto = vi.fn();
const mockActualizarGasto = vi.fn();
const mockObtenerGasto = vi.fn();
const mockCrearOperacion = vi.fn();
const mockRefreshOperaciones = vi.fn();
const mockRefreshCuentas = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockCuentasApi = {
  cuentas: [],
  cuentasActivas: [
    { id: "C1", nombre: "Caja Chica", tipo: "EFECTIVO", saldoActual: 10000, activo: true },
  ],
  cuentaFavorita: null as {
    id: string;
    nombre: string;
    tipo: string;
    saldoActual: number;
    activo: boolean;
    favorita: boolean;
  } | null,
  loading: false,
  refresh: mockRefreshCuentas,
  createCuenta: vi.fn(),
};

const mockGetProductos = vi.fn();
const mockGetProveedorProductos = vi.fn();
const mockGetProveedores = vi.fn();

vi.mock("@/clients/productosClient", () => ({
  productosClient: {
    getAll: (...args: unknown[]) => mockGetProductos(...args),
  },
}));

vi.mock("@/clients/proveedores/proveedoresClient", () => ({
  proveedoresClient: {
    getAll: (...args: unknown[]) => mockGetProveedores(...args),
    getProductos: (...args: unknown[]) => mockGetProveedorProductos(...args),
  },
}));

const mockGetClientes = vi.fn();
vi.mock("@/clients/clientes/clientesClient", () => ({
  clientesClient: {
    getAll: (...args: unknown[]) => mockGetClientes(...args),
  },
}));

vi.mock("@/clients/finanzasClient", () => ({
  finanzasClient: {
    crearGasto: (...args: unknown[]) => mockCrearGasto(...args),
    actualizarGasto: (...args: unknown[]) => mockActualizarGasto(...args),
    obtenerGasto: (...args: unknown[]) => mockObtenerGasto(...args),
  },
}));

vi.mock("@/app/providers/InventarioProvider", () => ({
  useInventario: () => mockInventarioApi,
}));

vi.mock("@/app/components/ui/Autocomplete", () => ({
  __esModule: true,
  default: ({
    options,
    value,
    onChange,
    dataTestId,
    disabled,
    placeholder,
    action,
    restoredSearch,
  }: {
    options?: { value: string; label: string; secondaryLabel?: unknown; searchText?: string }[];
    value: string;
    onChange: (v: string) => void;
    dataTestId?: string;
    disabled?: boolean;
    placeholder?: string;
    action?: { label: string; onSelect: (query: string) => void };
    restoredSearch?: string;
  }) => (
    <><input
      data-testid={dataTestId}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      data-restored-search={restoredSearch}
      data-options={JSON.stringify((options ?? []).map((o) => ({ value: o.value, label: o.label, secondaryLabel: typeof o.secondaryLabel === "string" ? o.secondaryLabel : o.searchText })))}
    />
    {action && <button type="button" disabled={disabled} onClick={() => action.onSelect("FO-340")}>{action.label}</button>}
    </>
  ),
}));

vi.mock("@/app/providers/OperacionesProvider", () => ({
  useOperaciones: () => ({
    create: mockCrearOperacion,
    loading: false,
    refresh: mockRefreshOperaciones,
  }),
}));

vi.mock("@/app/providers/CuentasFinancierasProvider", () => ({
  useCuentasFinancieras: () => mockCuentasApi,
}));

vi.mock("@/app/providers/ToastProvider", () => ({
  useToast: () => ({
    success: mockToastSuccess,
    error: mockToastError,
    info: vi.fn(),
  }),
}));

describe("OperacionCreateModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.removeItem("b2car.operaciones.cargarConFactura");
    mockInventarioApi.inventario = [];
    mockCuentasApi.cuentaFavorita = null;
    mockGetProductos.mockResolvedValue({ data: [], error: null });
    mockGetProveedorProductos.mockResolvedValue({ data: [], error: null });
    mockGetProveedores.mockResolvedValue({ data: [], error: null });
    vi.mocked(productoCompraClient.buscar).mockResolvedValue({ data: [], error: null });
    vi.mocked(productoCompraClient.preparar).mockReset().mockResolvedValue({ data: productoPreparado, error: null });
    mockGetClientes.mockResolvedValue({ data: [], error: null });
    mockCrearOperacion.mockResolvedValue({ id: "O-1" });
    mockCrearGasto.mockResolvedValue({
      data: { id: "G1", cuentaId: "C1", categoria: "ALQUILER", importe: 5000 },
      error: null,
    });
  });

  it("si hay un solo taller, no muestra el dropdown de talleres", async () => {
    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        onClose={vi.fn()}
      />
    );

    await runPendingPromises();

    expect(screen.queryByTestId("operaciones-create-taller")).not.toBeInTheDocument();
    expect(screen.queryByText("Taller")).not.toBeInTheDocument();
  });

  it("si hay una única línea, no aparece el icono de eliminar", async () => {
    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        onClose={vi.fn()}
      />
    );

    await runPendingPromises();

    expect(screen.getByTestId("operaciones-line-0")).toBeInTheDocument();
    expect(screen.queryByTestId("operaciones-line-0-remove")).not.toBeInTheDocument();
  });

  it("si hay dos líneas, aparece el icono de eliminar en ambas", async () => {
    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        onClose={vi.fn()}
      />
    );

    await runPendingPromises();

    await userEvent.click(screen.getByTestId("operaciones-add-line"));
    await runPendingPromises();

    expect(screen.getByTestId("operaciones-line-0")).toBeInTheDocument();
    expect(screen.getByTestId("operaciones-line-1")).toBeInTheDocument();
    expect(screen.getByTestId("operaciones-line-0-remove")).toBeInTheDocument();
    expect(screen.getByTestId("operaciones-line-1-remove")).toBeInTheDocument();
  });

  it("permite registrar un gasto sin descripción al seleccionar el tipo Gasto", async () => {
    const onClose = vi.fn();
    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        onClose={onClose}
      />
    );

    await runPendingPromises();

    // Cambiar a GASTO
    await userEvent.click(screen.getByTestId("operaciones-create-tipo-GASTO"));
    await runPendingPromises();

    expect(screen.getByTestId("gasto-categoria")).toBeInTheDocument();
    expect(screen.getByTestId("gasto-importe")).toBeInTheDocument();
    expect(screen.getByTestId("gasto-descripcion")).toBeInTheDocument();
    expect(screen.queryByTestId("operaciones-create-proveedor")).not.toBeInTheDocument();

    // Completar datos
    await userEvent.type(screen.getByTestId("pago-cuenta-0"), "C1");
    await userEvent.type(screen.getByTestId("gasto-importe"), "15000");

    // Guardar
    await userEvent.click(screen.getByTestId("modal-submit"));
    await runPendingPromises();

    await waitFor(() => {
      expect(mockCrearOperacion).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: "GASTO",
          categoria_gasto: "ALQUILER",
          monto: 15000,
          descripcion: null,
          idempotency_key: expect.stringMatching(/^[0-9a-f-]{36}$/i),
        })
      );
    });

    expect(mockRefreshCuentas).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("carga la cuenta del gasto por ID y guarda el nuevo monto", async () => {
    const onClose = vi.fn();
    mockObtenerGasto.mockResolvedValue({
      data: {
        id: "G1",
        cuentaId: "C2",
        cuentaNombre: "Caja archivada",
        cantidadPagos: 1,
        puedeCambiarImporte: true,
        categoria: "ALQUILER",
        importe: 5000,
        fecha: "2026-08-01T01:00:00Z",
        descripcion: "Alquiler mensual",
        tallerId: "T2",
        createdAt: "2026-08-01T01:00:00Z",
      },
      error: null,
    });
    mockActualizarGasto.mockResolvedValue({
      data: { id: "G1", cuentaId: "C2", categoria: "ALQUILER", importe: 8000 },
      error: null,
    });

    render(
      <OperacionEditGastoModal
        gastoId="G1"
        talleres={[{ id: "T1", nombre: "Taller Centro" }, { id: "T2", nombre: "Taller Norte" }]}
        onClose={onClose}
      />
    );

    await runPendingPromises();

    expect(screen.getByText("Editar gasto")).toBeInTheDocument();
    expect(mockObtenerGasto).toHaveBeenCalledWith("G1");
    expect(screen.getByTestId("operaciones-create-cuenta-financiera")).toHaveValue("C2");
    expect(screen.getByTestId("operaciones-create-cuenta-financiera")).toHaveAttribute("data-options", expect.stringContaining("Caja archivada"));
    expect(screen.getByTestId("operaciones-create-taller")).toHaveValue("T2");
    expect(screen.getByTestId("gasto-importe")).toHaveValue(5000);
    expect(screen.getByTestId("gasto-descripcion")).toHaveValue("Alquiler mensual");

    await userEvent.clear(screen.getByTestId("gasto-importe"));
    await userEvent.type(screen.getByTestId("gasto-importe"), "8000");

    await userEvent.click(screen.getByTestId("modal-submit"));
    await runPendingPromises();

    await waitFor(() => {
      expect(mockActualizarGasto).toHaveBeenCalledWith(
        "G1",
        {
          categoria: "ALQUILER",
          importe: 8000,
          idempotencyKey: expect.any(String),
        },
      );
    });

    expect(mockRefreshOperaciones).toHaveBeenCalledTimes(1);
    expect(mockRefreshCuentas).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("permite guardar un gasto pendiente sin seleccionar una cuenta", async () => {
    mockActualizarGasto.mockResolvedValue({ data: { id: "G2" }, error: null });
    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        gasto={{ id: "G2", cuentaId: "", cantidadPagos: 0, categoria: "ALQUILER", importe: 5000,
          fecha: "2026-08-01", createdAt: "2026-08-01", descripcion: null }}
        onClose={vi.fn()}
      />
    );
    await runPendingPromises();

    expect(screen.getByPlaceholderText("Sin pagos registrados")).toBeDisabled();
    await userEvent.type(screen.getByTestId("gasto-descripcion"), "Alquiler pendiente");
    await userEvent.click(screen.getByTestId("modal-submit"));

    expect(mockActualizarGasto).toHaveBeenCalledWith("G2", {
      categoria: "ALQUILER",
      descripcion: "Alquiler pendiente",
      idempotencyKey: expect.any(String),
    });
  });

  it("si hay multiples talleres, muestra el dropdown de talleres", async () => {
    render(
      <OperacionCreateModal
        open
        talleres={[
          { id: "T1", nombre: "Taller Centro" },
          { id: "T2", nombre: "Taller Norte" },
        ]}
        onClose={vi.fn()}
      />
    );

    await runPendingPromises();

    expect(screen.getByTestId("operaciones-create-taller")).toBeInTheDocument();
  });

  it("si hay multiples talleres, muestra el dropdown de talleres en GASTO y permite cambiarlo", async () => {
    render(
      <OperacionCreateModal
        open
        talleres={[
          { id: "T1", nombre: "Taller Centro" },
          { id: "T2", nombre: "Taller Norte" },
        ]}
        onClose={vi.fn()}
      />
    );

    await runPendingPromises();

    // Cambiar a GASTO
    await userEvent.click(screen.getByTestId("operaciones-create-tipo-GASTO"));
    await runPendingPromises();

    expect(screen.getByTestId("operaciones-create-taller")).toBeInTheDocument();
    expect(screen.getByTestId("operaciones-create-taller")).toHaveValue("T1");

    // Cambiar de taller a T2
    fireEvent.change(screen.getByTestId("operaciones-create-taller"), { target: { value: "T2" } });

    await userEvent.type(screen.getByTestId("pago-cuenta-0"), "C1");
    await userEvent.type(screen.getByTestId("gasto-importe"), "5000");

    await userEvent.click(screen.getByTestId("modal-submit"));
    await runPendingPromises();

    await waitFor(() => {
      expect(mockCrearOperacion).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: "GASTO",
          taller_id: "T2",
          monto: 5000,
        })
      );
    });
  });

  it("preselecciona el primer taller y la cuenta favorita", async () => {
    mockCuentasApi.cuentaFavorita = {
      id: "C-FAVORITA",
      nombre: "Caja principal",
      tipo: "EFECTIVO",
      saldoActual: 10000,
      activo: true,
      favorita: true,
    };

    render(
      <OperacionCreateModal
        open
        talleres={[
          { id: "T1", nombre: "Taller Centro" },
          { id: "T2", nombre: "Taller Norte" },
        ]}
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("operaciones-create-taller")).toHaveValue("T1");
      expect(screen.getByTestId("operaciones-create-cuenta-financiera")).toHaveValue("C-FAVORITA");
    });
  });

  it("crea una venta contextual para el stock y taller preseleccionados", async () => {
    mockInventarioApi.inventario = [{
      id: "S-CONTEXTO",
      nombre: "Filtro de Aceite",
      codigo: "FA-01",
      precioUnitario: 3500,
      costoUnitario: 2000,
      stockActual: 10,
    }];
    mockCrearOperacion.mockResolvedValue({ id: "O-1" });
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(
      <OperacionCreateModal
        open
        talleres={[
          { id: "T-1", nombre: "Taller Centro" },
          { id: "T-2", nombre: "Taller Norte" },
        ]}
        initialCuentaId="C-1"
        contextualStock={{ stockId: "S-CONTEXTO", tallerId: "T-2" }}
        onSuccess={onSuccess}
        onClose={onClose}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("operaciones-line-0-stock")).toHaveValue("S-CONTEXTO");
      expect(screen.getByTestId("operaciones-line-0-unitario")).toHaveValue(3500);
    });

    expect(screen.getByTestId("operaciones-line-0-stock")).toBeDisabled();
    expect(screen.queryByTestId("operaciones-create-taller")).not.toBeInTheDocument();
    expect(screen.queryByTestId("operaciones-create-tipo-GASTO")).not.toBeInTheDocument();
    expect(screen.queryByTestId("operaciones-add-line")).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId("modal-submit"));

    await waitFor(() => {
      expect(mockCrearOperacion).toHaveBeenCalledWith(expect.objectContaining({
        tipo: "VENTA",
        taller_id: "T-2",
        cuenta_financiera_id: "C-1",
        lineas: [
          expect.objectContaining({
            stock_id: "S-CONTEXTO",
            cantidad: 1,
            monto_unitario: 3500,
            delta_cantidad: -1,
          }),
        ],
      }));
    });

    expect(mockRefreshCuentas).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("permite cambiar una operación contextual a compra y usa el costo del producto", async () => {
    mockInventarioApi.inventario = [{
      id: "S-CONTEXTO",
      nombre: "Filtro de Aceite",
      codigo: "FA-01",
      precioUnitario: 3500,
      costoUnitario: 2000,
      stockActual: 10,
    }];
    mockCrearOperacion.mockResolvedValue({ id: "O-2" });

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T-2", nombre: "Taller Norte" }]}
        initialCuentaId="C-1"
        contextualStock={{ stockId: "S-CONTEXTO", tallerId: "T-2" }}
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("operaciones-line-0-unitario")).toHaveValue(3500);
    });
    await userEvent.click(screen.getByTestId("operaciones-create-tipo-COMPRA"));

    await waitFor(() => {
      expect(screen.getByTestId("operaciones-line-0-unitario")).toHaveValue(2000);
    });
    await userEvent.click(screen.getByTestId("modal-submit"));

    await waitFor(() => {
      expect(mockCrearOperacion).toHaveBeenCalledWith(expect.objectContaining({
        tipo: "COMPRA",
        taller_id: "T-2",
        lineas: [expect.objectContaining({
          stock_id: "S-CONTEXTO",
          monto_unitario: 2000,
          delta_cantidad: 1,
        })],
      }));
    });
  });

  it("ofrece agendar el vencimiento después de crear la compra y permite omitirlo", async () => {
    mockInventarioApi.inventario = [{
      id: "S-CONTEXTO", nombre: "Filtro de Aceite", costoUnitario: 2000, stockActual: 10,
    }];
    const receptor = { razonSocial: null, cuit: null, condicionIva: null };
    vi.mocked(comprobantesRecibidosClient.listByOperacion).mockResolvedValue({
      operacion: { id: "O-1", tipo: "COMPRA", montoTotal: 2420, proveedorId: null },
      precarga: { proveedorId: null, emisor: { ...receptor, domicilio: null }, receptor },
      comprobantes: [],
      resumen: {
        montoOperacion: 2420, cantidadFacturas: 0, totalFacturas: 0, diferenciaFacturas: -2420,
        cantidadRetenciones: 0, totalRetenciones: 0,
      },
    });
    vi.mocked(comprobantesRecibidosClient.create).mockImplementation(async (operacionId, input) => ({
      ...input,
      id: "factura-compra",
      operacionId,
      operacionTipo: "COMPRA",
      total: 2420,
      totalConceptos: 2420,
      totalPercepciones: 0,
      createdAt: "",
      updatedAt: "",
    }));
    const onClose = vi.fn();
    render(<OperacionCreateModal
      open
      talleres={[{ id: "T-2", nombre: "Taller Norte" }]}
      initialCuentaId="C1"
      onClose={onClose}
    />);

    await userEvent.click(screen.getByTestId("operaciones-create-tipo-COMPRA"));
    fireEvent.change(screen.getByTestId("operaciones-line-0-stock"), { target: { value: "S-CONTEXTO" } });
    await userEvent.click(screen.getByRole("switch", { name: "Cargar con factura" }));
    fireEvent.click(screen.getByTestId("operacion-factura-clase-A"));
    fireEvent.change(screen.getByTestId("operacion-factura-numero"), { target: { value: "0001-00000001" } });
    fireEvent.change(screen.getByTestId("operacion-factura-emisor-razon-social"), { target: { value: "Proveedor" } });
    fireEvent.change(screen.getByTestId("operacion-factura-emisor-cuit"), { target: { value: "30712345678" } });
    fireEvent.change(screen.getByTestId("operacion-factura-emisor-condicion-iva"), { target: { value: "RESPONSABLE_INSCRIPTO" } });
    fireEvent.click(screen.getByTestId("operacion-factura-fecha-vencimiento"));
    fireEvent.click(screen.getByTestId("operacion-factura-fecha-vencimiento-today-btn"));
    await userEvent.click(screen.getByTestId("modal-submit"));

    const dialog = await screen.findByRole("dialog", { name: "Vencimiento de factura" });
    expect(dialog).toHaveTextContent("0001-00000001");
    expect(mockCrearOperacion).toHaveBeenCalledOnce();
    expect(comprobantesRecibidosClient.create).toHaveBeenCalledWith(
      "O-1", expect.objectContaining({ fechaVencimiento: expect.any(String) }), expect.any(String),
    );
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(comprobantesRecibidosClient.crearTurnoVencimiento).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("mantiene abierto el modal contextual cuando el backend informa stock insuficiente", async () => {
    mockInventarioApi.inventario = [{
      id: "S-CONTEXTO",
      nombre: "Filtro de Aceite",
      codigo: "FA-01",
      precioUnitario: 3500,
      costoUnitario: 2000,
      stockActual: 1,
    }];
    mockCrearOperacion.mockRejectedValue(new Error("Stock insuficiente"));
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T-2", nombre: "Taller Norte" }]}
        initialCuentaId="C-1"
        contextualStock={{ stockId: "S-CONTEXTO", tallerId: "T-2" }}
        onSuccess={onSuccess}
        onClose={onClose}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("operaciones-line-0-unitario")).toHaveValue(3500);
    });
    await userEvent.clear(screen.getByTestId("operaciones-line-0-cantidad"));
    await userEvent.type(screen.getByTestId("operaciones-line-0-cantidad"), "2");
    await userEvent.click(screen.getByTestId("modal-submit"));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Error creando operación", "Stock insuficiente");
    });
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("permite registrar una venta seleccionando item y guardando", async () => {
    vi.mocked(mockInventarioApi).inventario = [
      {
        id: "S1",
        nombre: "Filtro de Aceite",
        codigo: "FA-01",
        precioUnitario: 3500,
        costoUnitario: 2000,
        stockActual: 10,
      },
    ];

    const onClose = vi.fn();
    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="VENTA"
        initialCuentaId="C1"
        onClose={onClose}
      />
    );

    await runPendingPromises();

    // Seleccionar stock en la linea 0
    await userEvent.type(screen.getByTestId("operaciones-line-0-stock"), "S1");

    // Click submit
    await userEvent.click(screen.getByTestId("modal-submit"));
    await runPendingPromises();

    expect(screen.getByTestId("modal-submit")).toBeInTheDocument();
  });

  it("permite registrar una compra con importe 0 sin cuenta financiera", async () => {
    vi.mocked(mockInventarioApi).inventario = [
      {
        id: "S-ZERO",
        nombre: "Repuesto Sin Costo",
        codigo: "RSC-01",
        precioUnitario: 1000,
        costoUnitario: 0,
        stockActual: 0,
      },
    ];
    mockCrearOperacion.mockResolvedValueOnce({
      id: "OP-ZERO",
      tenant_id: "T1",
    });

    const onClose = vi.fn();
    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="COMPRA"
        initialCuentaId=""
        onClose={onClose}
      />
    );

    await runPendingPromises();

    // Seleccionar stock en la linea 0
    await userEvent.type(screen.getByTestId("operaciones-line-0-stock"), "S-ZERO");

    const submitBtn = screen.getByTestId("modal-submit");
    expect(submitBtn).not.toBeDisabled();

    await userEvent.click(submitBtn);
    await runPendingPromises();

    expect(mockCrearOperacion).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: "COMPRA",
        cuenta_financiera_id: null,
        lineas: [
          expect.objectContaining({
            stock_id: "S-ZERO",
            monto_unitario: 0,
          }),
        ],
      })
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("permite registrar una venta con observaciones", async () => {
    mockInventarioApi.inventario = [{
      id: "S-VENTA",
      nombre: "Filtro de Aceite",
      codigo: "FA-01",
      precioUnitario: 3500,
      costoUnitario: 2000,
      stockActual: 10,
    }];
    const onClose = vi.fn();
    mockCrearOperacion.mockResolvedValue({ id: "OP-1", tipo: "VENTA" });

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialCuentaId="C1"
        contextualStock={{ stockId: "S-VENTA", tallerId: "T1" }}
        onClose={onClose}
      />
    );

    await runPendingPromises();

    await userEvent.type(screen.getByTestId("operaciones-stock-observaciones"), "Cliente solicita factura luego");

    const submitBtn = screen.getByTestId("modal-submit");
    expect(submitBtn).not.toBeDisabled();

    await userEvent.click(submitBtn);
    await runPendingPromises();

    expect(mockCrearOperacion).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: "VENTA",
        observaciones: "Cliente solicita factura luego",
      })
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("permite registrar un gasto con observaciones", async () => {
    const onClose = vi.fn();
    mockCrearGasto.mockResolvedValue({
      data: { id: "G1", cuentaId: "C1", categoria: "ALQUILER", importe: 10000 },
      error: null,
    });

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        onClose={onClose}
      />
    );

    await runPendingPromises();

    await userEvent.click(screen.getByTestId("operaciones-create-tipo-GASTO"));
    await runPendingPromises();

    const observacionesToggle = screen.getByTestId("operaciones-observaciones-toggle");
    expect(observacionesToggle).toHaveTextContent("Observaciones adicionales");
    await userEvent.click(observacionesToggle);

    await userEvent.type(screen.getByTestId("pago-cuenta-0"), "C1");
    await userEvent.type(screen.getByTestId("gasto-importe"), "10000");
    await userEvent.type(screen.getByTestId("gasto-observaciones"), "Se abonó con recargo por mora");

    await userEvent.click(screen.getByTestId("modal-submit"));
    await runPendingPromises();

    await waitFor(() => {
      expect(mockCrearOperacion).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: "GASTO",
          monto: 10000,
          observaciones: "Se abonó con recargo por mora",
        })
      );
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("permite registrar un gasto diferido sin pago inmediato (estado_pago PENDIENTE)", async () => {
    const onClose = vi.fn();
    mockCrearOperacion.mockResolvedValueOnce({
      id: "OP-GASTO-DIFERIDO",
      tipo: "GASTO",
    });

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        onClose={onClose}
      />
    );

    await runPendingPromises();

    await userEvent.click(screen.getByTestId("operaciones-create-tipo-GASTO"));
    await runPendingPromises();

    await userEvent.type(screen.getByTestId("gasto-importe"), "15000");

    // Eliminar la cuenta de pago para diferir el gasto
    const removeBtn = screen.getByTestId("pago-remove-0");
    await userEvent.click(removeBtn);
    await runPendingPromises();

    expect(screen.getByTestId("pago-empty-notice")).toBeInTheDocument();

    const submitBtn = screen.getByTestId("modal-submit");
    expect(submitBtn).not.toBeDisabled();

    await userEvent.click(submitBtn);
    await runPendingPromises();

    await waitFor(() => {
      expect(mockCrearOperacion).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: "GASTO",
          monto: 15000,
          cuenta_financiera_id: null,
          estado_pago: "PENDIENTE",
          pagos: undefined,
        })
      );
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("al comprar con disabledProveedor, filtra los productos para mostrar solo los de ese proveedor y aplica su costo de referencia", async () => {
    mockInventarioApi.inventario = [
      {
        id: "S1",
        productoId: "PROD-1",
        nombre: "Aceite Total 10W40",
        codigo: "AC-10",
        precioUnitario: 5000,
        costoUnitario: 3000,
        stockActual: 5,
      },
      {
        id: "S2",
        productoId: "PROD-2",
        nombre: "Filtro Bosch",
        codigo: "FB-01",
        precioUnitario: 4000,
        costoUnitario: 2200,
        stockActual: 10,
      },
    ];

    mockGetProveedores.mockResolvedValue({
      data: [{ id: "PROV-1", nombre: "Distribuidora Total" }],
      error: null,
    });
    mockGetProductos.mockResolvedValue({
      data: [{ id: "PROD-1", nombre: "Aceite Total 10W40", codigo: "AC-10" }],
      error: null,
    });
    mockGetProveedorProductos.mockResolvedValue({
      data: [
        {
          id: "PP1",
          producto_id: "PROD-1",
          proveedor_id: "PROV-1",
          codigo_proveedor: "SKU-TOTAL-01",
          costo_referencia: 2750,
          es_predeterminado: true,
        },
      ],
      error: null,
    });

    const onClose = vi.fn();
    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="COMPRA"
        initialCuentaId="C1"
        initialProveedorId="PROV-1"
        disabledProveedor
        onClose={onClose}
      />
    );

    await runPendingPromises();

    await waitFor(() => {
      expect(mockGetProductos).toHaveBeenCalledWith({ proveedorId: "PROV-1" });
      expect(mockGetProveedorProductos).toHaveBeenCalledWith("PROV-1");
    });

    // Validar que en el selector de productos solo figure el producto del proveedor (S1)
    const stockInput = screen.getByTestId("operaciones-line-0-stock");
    await waitFor(() => {
      const options = JSON.parse(stockInput.getAttribute("data-options") || "[]");
      expect(options).toHaveLength(1);
      expect(options[0].value).toBe("S1");
      expect(options[0].label).toBe("Aceite Total 10W40");
      expect(options[0].secondaryLabel).toContain("SKU-TOTAL-01");
      expect(options[0].secondaryLabel).not.toContain("SKU Prov:");
    });

    // Seleccionar el item S1 y verificar que tome el costo_referencia (2750)
    await userEvent.clear(stockInput);
    await userEvent.type(stockInput, "S1");

    await waitFor(() => {
      expect(screen.getByTestId("operaciones-line-0-unitario")).toHaveValue(2750);
    });

    // Confirmar la compra
    await userEvent.click(screen.getByTestId("modal-submit"));
    await runPendingPromises();

    await waitFor(() => {
      expect(mockCrearOperacion).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: "COMPRA",
          proveedor_id: "PROV-1",
          lineas: [
            expect.objectContaining({
              stock_id: "S1",
              monto_unitario: 2750,
              delta_cantidad: 1,
            }),
          ],
        })
      );
    });
  });

  it("si el proveedor no tiene productos asociados en el taller, muestra aviso informativo", async () => {
    mockInventarioApi.inventario = [
      {
        id: "S1",
        productoId: "PROD-1",
        nombre: "Aceite Total 10W40",
        codigo: "AC-10",
        precioUnitario: 5000,
        costoUnitario: 3000,
        stockActual: 5,
      },
    ];

    mockGetProveedores.mockResolvedValue({
      data: [{ id: "PROV-VACIO", nombre: "Proveedor Nuevo" }],
      error: null,
    });
    mockGetProductos.mockResolvedValue({ data: [], error: null });
    mockGetProveedorProductos.mockResolvedValue({ data: [], error: null });

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="COMPRA"
        initialCuentaId="C1"
        initialProveedorId="PROV-VACIO"
        disabledProveedor
        onClose={vi.fn()}
      />
    );

    await runPendingPromises();

    await waitFor(() => {
      expect(screen.getByTestId("operacion-empty-proveedor-prods")).toBeInTheDocument();
      expect(screen.getByText(/No hay productos de Proveedor Nuevo registrados en el inventario/i)).toBeInTheDocument();
    });
  });

  it("crea un producto sin proveedor y conserva los otros renglones de la compra", async () => {
    const user = userEvent.setup();
    mockInventarioApi.inventario = [{
      id: "S1", productoId: "P1", nombre: "Aceite", codigo: "A-1",
      precioUnitario: 5000, costoUnitario: 3000, stockActual: 5,
    }];
    vi.mocked(productoCompraClient.preparar).mockResolvedValue({
      data: { ...productoPreparado, costoReferencia: null, costoUnitario: 6200 },
      error: null,
    });

    render(<OperacionCreateModal open initialTipo="COMPRA" initialCuentaId="C1"
      talleres={[{ id: "T1", nombre: "Taller Centro" }]} onClose={vi.fn()} />);
    await runPendingPromises();
    fireEvent.change(screen.getByTestId("operaciones-line-0-stock"), { target: { value: "S1" } });
    await user.click(screen.getByTestId("operaciones-add-line"));
    await user.click(within(screen.getByTestId("operaciones-line-1")).getByRole("button", { name: "Nuevo producto" }));
    const panel = within(screen.getByRole("region", { name: "Nuevo producto" }));
    const crear = panel.getByRole("button", { name: "Crear" });
    expect(panel.getByRole("button", { name: "Cancelar" }).className).toBe(screen.getByTestId("modal-cancel").className);
    expect(crear.className).toBe(screen.getByTestId("modal-submit").className);
    expect(screen.queryByRole("textbox", { name: /Código de proveedor/ })).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Nombre" }), productoPreparado.nombre);
    await user.click(crear);

    expect(productoCompraClient.preparar).toHaveBeenCalledWith(expect.objectContaining({
      modo: "crear", tallerId: "T1", proveedorId: null, nombre: productoPreparado.nombre,
    }));
    expect(vi.mocked(productoCompraClient.preparar).mock.calls[0][0]).not.toHaveProperty("codigoProveedor");
    expect(await screen.findByTestId("operaciones-line-1-stock")).toHaveValue(productoPreparado.stockId);
    expect(screen.getByTestId("operaciones-line-1-unitario")).toHaveValue(6200);
    expect(screen.getByTestId("operaciones-line-0-stock")).toHaveValue("S1");
    await user.click(screen.getByTestId("modal-submit"));
    expect(mockCrearOperacion).toHaveBeenCalledWith(expect.objectContaining({
      tipo: "COMPRA", proveedor_id: null, lineas: [
        expect.objectContaining({ stock_id: "S1" }),
        expect.objectContaining({ stock_id: productoPreparado.stockId, monto_unitario: 6200 }),
      ],
    }));
  });

  it("muestra el código de proveedor al seleccionarlo durante el alta y conserva el borrador", async () => {
    const user = userEvent.setup();
    mockGetProveedores.mockResolvedValue({ data: [{ id: "PROV-1", nombre: "Distribuidora" }], error: null });

    render(<OperacionCreateModal open initialTipo="COMPRA"
      talleres={[{ id: "T1", nombre: "Taller Centro" }]} onClose={vi.fn()} />);
    await runPendingPromises();
    await user.click(screen.getByRole("button", { name: "Nuevo producto" }));

    const panel = within(screen.getByRole("region", { name: "Nuevo producto" }));
    await user.type(panel.getByRole("textbox", { name: "Nombre" }), productoPreparado.nombre);
    expect(panel.queryByRole("textbox", { name: /Código de proveedor/ })).not.toBeInTheDocument();

    const proveedor = screen.getByTestId("operaciones-create-proveedor");
    fireEvent.change(proveedor, { target: { value: "PROV-1" } });
    await runPendingPromises();

    expect(proveedor).toHaveValue("PROV-1");
    expect(panel.getByRole("textbox", { name: "Nombre" })).toHaveValue(productoPreparado.nombre);
    expect(panel.getByRole("textbox", { name: "Código interno" })).toHaveValue(productoPreparado.codigo);
    await user.type(panel.getByRole("textbox", { name: /Código de proveedor/ }), "REF-340");
    await user.click(panel.getByRole("button", { name: "Crear" }));

    expect(productoCompraClient.preparar).toHaveBeenCalledWith(expect.objectContaining({
      modo: "crear", proveedorId: "PROV-1", nombre: productoPreparado.nombre,
      codigo: productoPreparado.codigo, codigoProveedor: "REF-340",
    }));
    expect(await screen.findByTestId("operaciones-line-0-stock")).toHaveValue(productoPreparado.stockId);
  });

  it("crea dos productos en sus renglones y conserva la factura y el unitario editado", async () => {
    const user = userEvent.setup();
    mockInventarioApi.inventario = [{
      id: "S1", productoId: "P1", nombre: "Aceite", codigo: "A-1",
      precioUnitario: 5000, costoUnitario: 3000, stockActual: 5,
    }];
    mockGetProductos.mockResolvedValue({ data: [{ id: "P1" }], error: null });
    mockGetProveedores.mockResolvedValue({ data: [{ id: "PROV-1", nombre: "Distribuidora" }], error: null });
    const segundo = { ...productoPreparado, stockId: "S-SEGUNDO", productoId: "P-SEGUNDO", nombre: "Otro filtro", codigo: "FO-350" };
    vi.mocked(productoCompraClient.preparar)
      .mockResolvedValueOnce({ data: productoPreparado, error: null })
      .mockResolvedValueOnce({ data: segundo, error: null });

    render(<OperacionCreateModal open initialTipo="COMPRA" initialProveedorId="PROV-1"
      talleres={[{ id: "T1", nombre: "Taller Centro" }]} onClose={vi.fn()} />);
    await runPendingPromises();
    await user.click(screen.getByTestId("operacion-cargar-con-factura-switch"));
    fireEvent.change(screen.getByTestId("operacion-factura-numero"), { target: { value: "0001-00000001" } });
    fireEvent.change(screen.getByTestId("operaciones-line-0-stock"), { target: { value: "S1" } });
    fireEvent.change(screen.getByTestId("operaciones-line-0-unitario"), { target: { value: "4190" } });

    for (const [linea, producto] of [productoPreparado, segundo].entries()) {
      await user.click(screen.getByTestId("operaciones-add-line"));
      await user.click(within(screen.getByTestId(`operaciones-line-${linea + 1}`)).getByRole("button", { name: "Nuevo producto" }));
      await user.type(screen.getByRole("textbox", { name: "Nombre" }), producto.nombre);
      fireEvent.change(screen.getByRole("textbox", { name: "Código interno" }), { target: { value: producto.codigo } });
      if (linea === 0) {
        const stock = within(screen.getByRole("group", { name: "Stock en Taller Centro" }));
        fireEvent.change(screen.getByRole("spinbutton", { name: "Precio de compra" }), { target: { value: "6200" } });
        fireEvent.change(screen.getByRole("spinbutton", { name: "Precio de venta" }), { target: { value: "8900" } });
        await user.click(screen.getByRole("textbox", { name: "Categorías" }));
        await user.click(screen.getByRole("checkbox", { name: "Filtros" }));
        await user.keyboard("{Escape}");
        fireEvent.change(stock.getByRole("spinbutton", { name: "Stock mínimo" }), { target: { value: "4" } });
        fireEvent.change(stock.getByRole("spinbutton", { name: "Stock máximo" }), { target: { value: "3" } });
        await user.click(screen.getByRole("button", { name: "Crear" }));
        expect(screen.getByText(/El máximo debe ser igual o mayor/)).toBeVisible();
        expect(productoCompraClient.preparar).not.toHaveBeenCalled();
        fireEvent.change(stock.getByRole("spinbutton", { name: "Stock máximo" }), { target: { value: "20" } });
      }
      await user.click(screen.getByRole("button", { name: "Crear" }));

      expect(await screen.findByTestId(`operaciones-line-${linea + 1}-stock`)).toHaveValue(producto.stockId);
      expect(screen.getByTestId(`operaciones-line-${linea + 1}-cantidad`)).toHaveFocus();
      expect(screen.getByTestId("operaciones-line-0-unitario")).toHaveValue(4190);
      expect(screen.getByTestId("operacion-factura-numero")).toHaveValue("0001-00000001");
    }
    expect(productoCompraClient.preparar).toHaveBeenNthCalledWith(1, expect.objectContaining({
      tallerId: "T1", costoUnitario: 6200, precioUnitario: 8900, categorias: ["Filtros"], stockMinimo: 4, stockMaximo: 20,
    }));
    expect(productoCompraClient.preparar).toHaveBeenLastCalledWith(expect.objectContaining({
      modo: "crear", proveedorId: "PROV-1", tallerId: "T1", codigo: "FO-350", nombre: "Otro filtro",
    }));
  });

  it("conserva la búsqueda al cancelar el alta y puede vincular un artículo del catálogo", async () => {
    const user = userEvent.setup();
    const existente = { id: "P-CATALOGO", nombre: "Filtro del catálogo", codigo: "FO-340" };
    vi.mocked(productoCompraClient.buscar).mockResolvedValue({ data: [existente], error: null });
    vi.mocked(productoCompraClient.preparar).mockResolvedValue({
      data: { ...productoPreparado, productoId: existente.id, nombre: existente.nombre, costoReferencia: 7500 },
      error: null,
    });

    render(<OperacionCreateModal open initialTipo="COMPRA" initialProveedorId="PROV-1"
      talleres={[{ id: "T1", nombre: "Taller Centro" }]} onClose={vi.fn()} />);
    await runPendingPromises();
    await user.click(screen.getByRole("button", { name: "Nuevo producto" }));
    const panel = screen.getByRole("region", { name: "Nuevo producto" });
    expect(within(panel).queryByRole("button", { name: /Nuevo producto/ })).not.toBeInTheDocument();
    expect(within(panel).getByRole("textbox", { name: "Código interno" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Hay un alta pendiente" }));
    expect(panel).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Código interno" })).toHaveValue("FO-340");
    await user.click(within(panel).getByRole("button", { name: "Cancelar" }));
    expect(screen.getByTestId("operaciones-line-0-stock")).toHaveAttribute("data-restored-search", "FO-340");
    expect(productoCompraClient.preparar).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Nuevo producto" }));
    await user.click(await screen.findByRole("button", { name: /Filtro del catálogo.*Usar producto/ }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Stock mínimo" }), { target: { value: "2" } });
    await user.click(screen.getByRole("button", { name: "Vincular y agregar" }));
    expect(await screen.findByTestId("operaciones-line-0-stock")).toHaveValue("S-NUEVO");
    expect(screen.getByTestId("operaciones-line-0-unitario")).toHaveValue(7500);
    expect(productoCompraClient.preparar).toHaveBeenCalledWith(expect.objectContaining({
      modo: "vincular", productoId: existente.id, proveedorId: "PROV-1", tallerId: "T1", stockMinimo: 2, stockMaximo: 0,
    }));
  });

  it("mantiene el borrador y reusa el identificador del producto al reintentar", async () => {
    const user = userEvent.setup();
    vi.mocked(productoCompraClient.preparar)
      .mockRejectedValueOnce(new Error("La respuesta se perdió"))
      .mockResolvedValueOnce({ data: productoPreparado, error: null });

    render(<OperacionCreateModal open initialTipo="COMPRA" initialProveedorId="PROV-1"
      talleres={[{ id: "T1", nombre: "Taller Centro" }]} onClose={vi.fn()} />);
    await runPendingPromises();
    await user.click(screen.getByRole("button", { name: "Nuevo producto" }));
    await user.type(screen.getByRole("textbox", { name: "Nombre" }), productoPreparado.nombre);
    await user.click(screen.getByRole("button", { name: "Crear" }));
    expect(await screen.findByText(/No se pudo preparar el producto/)).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue(productoPreparado.nombre);
    expect(mockCrearOperacion).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Crear" }));
    expect(await screen.findByTestId("operaciones-line-0-stock")).toHaveValue(productoPreparado.stockId);
    const llamadas = vi.mocked(productoCompraClient.preparar).mock.calls;
    expect(llamadas).toHaveLength(2);
    expect(llamadas[1][0]).toEqual(llamadas[0][0]);
  });

  it("aplica el cambio de taller pendiente desde el botón Cancelar del alta", async () => {
    const user = userEvent.setup();
    render(<OperacionCreateModal open initialTipo="COMPRA" initialProveedorId="PROV-1"
      talleres={[{ id: "T1", nombre: "Taller Centro" }, { id: "T2", nombre: "Taller Norte" }]} onClose={vi.fn()} />);
    await runPendingPromises();
    await user.click(screen.getByRole("button", { name: "Nuevo producto" }));
    fireEvent.change(screen.getByTestId("operaciones-create-taller"), { target: { value: "T2" } });
    expect(screen.getByTestId("operaciones-create-taller")).toHaveValue("T1");
    expect(screen.queryByRole("button", { name: /Descartar alta/ })).not.toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "Nuevo producto" });
    await user.click(within(panel).getByRole("button", { name: "Cancelar" }));
    expect(screen.getByTestId("operaciones-create-taller")).toHaveValue("T2");
    expect(panel).not.toBeInTheDocument();
    expect(productoCompraClient.preparar).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Nuevo producto" }));
    expect(screen.getByRole("group", { name: "Stock en Taller Norte" })).toBeVisible();
  });

  it("al crear una venta permite seleccionar un cliente y envía cliente_id en el payload", async () => {
    mockInventarioApi.inventario = [{
      id: "S-VENTA",
      productoId: "P-VENTA",
      nombre: "Filtro Aire",
      codigo: "FA-01",
      precioUnitario: 3500,
      costoUnitario: 2000,
      stockActual: 10,
    }];
    mockGetClientes.mockResolvedValue({
      data: [{ id: "CLI-1", nombre: "Juan Perez", dni_cuil: "20123456789" }],
      error: null,
    });
    const onClose = vi.fn();
    mockCrearOperacion.mockResolvedValue({ id: "OP-1", tipo: "VENTA" });

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialCuentaId="C1"
        initialTipo="VENTA"
        onClose={onClose}
      />
    );

    await runPendingPromises();

    // Seleccionar cliente
    const clienteInput = screen.getByTestId("operaciones-create-cliente");
    expect(clienteInput).toBeInTheDocument();
    await userEvent.clear(clienteInput);
    await userEvent.type(clienteInput, "CLI-1");

    // Seleccionar item
    const stockInput = screen.getByTestId("operaciones-line-0-stock");
    await userEvent.type(stockInput, "S-VENTA");

    const submitBtn = screen.getByTestId("modal-submit");
    expect(submitBtn).not.toBeDisabled();

    await userEvent.click(submitBtn);
    await runPendingPromises();

    expect(mockCrearOperacion).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: "VENTA",
        cliente_id: "CLI-1",
      })
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("al vender con disabledCliente, preselecciona el cliente y lo desactiva en el selector", async () => {
    mockInventarioApi.inventario = [{
      id: "S-VENTA",
      productoId: "P-VENTA",
      nombre: "Filtro Aire",
      codigo: "FA-01",
      precioUnitario: 3500,
      costoUnitario: 2000,
      stockActual: 10,
    }];
    mockGetClientes.mockResolvedValue({
      data: [{ id: "CLI-LOCKED", nombre: "María Gomez" }],
      error: null,
    });
    const onClose = vi.fn();
    mockCrearOperacion.mockResolvedValue({ id: "OP-1", tipo: "VENTA" });

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialCuentaId="C1"
        initialTipo="VENTA"
        initialClienteId="CLI-LOCKED"
        disabledCliente
        onClose={onClose}
      />
    );

    await runPendingPromises();

    expect(screen.getByTestId("operaciones-create-cliente")).toBeDisabled();
    expect(screen.getByTestId("operaciones-create-cliente")).toHaveValue("CLI-LOCKED");

    const stockInput = screen.getByTestId("operaciones-line-0-stock");
    await userEvent.type(stockInput, "S-VENTA");

    await userEvent.click(screen.getByTestId("modal-submit"));
    await runPendingPromises();

    expect(mockCrearOperacion).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: "VENTA",
        cliente_id: "CLI-LOCKED",
      })
    );
  });

  it("permite registrar una venta diferida eliminando la cuenta de pago, guardando con saldo pendiente", async () => {
    mockCuentasApi.cuentaFavorita = {
      id: "C-FAV",
      nombre: "Banco Galicia",
      tipo: "BANCO",
      saldoActual: 50000,
      activo: true,
      favorita: true,
    };

    mockInventarioApi.inventario = [{
      id: "S-VENTA",
      productoId: "P-VENTA",
      nombre: "Batería 12V",
      codigo: "BAT-12",
      precioUnitario: 52000,
      costoUnitario: 30000,
      stockActual: 5,
    }];
    mockCrearOperacion.mockResolvedValue({ id: "OP-DIF", tipo: "VENTA" });
    const onClose = vi.fn();

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="VENTA"
        onClose={onClose}
      />
    );

    await runPendingPromises();

    // Seleccionar item
    const stockInput = screen.getByTestId("operaciones-line-0-stock");
    await userEvent.type(stockInput, "S-VENTA");

    // Desplegar vista avanzada para ver la tarjeta de pago
    const toggleBtn = screen.getByTestId("cobro-advanced-toggle");
    await userEvent.click(toggleBtn);
    await runPendingPromises();

    // Eliminar la cuenta de pago
    const removeBtn = screen.getByTestId("pago-remove-0");
    await userEvent.click(removeBtn);
    await runPendingPromises();

    // Verificar que se muestre el aviso de sin cobro inmediato
    expect(screen.getByTestId("pago-empty-notice")).toBeInTheDocument();

    // El botón submit debe estar habilitado
    const submitBtn = screen.getByTestId("modal-submit");
    expect(submitBtn).not.toBeDisabled();

    await userEvent.click(submitBtn);
    await runPendingPromises();

    // Verificar que se envíe con estado_pago: PENDIENTE y sin cuenta_financiera_id
    expect(mockCrearOperacion).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: "VENTA",
        taller_id: "T1",
        cuenta_financiera_id: null,
        estado_pago: "PENDIENTE",
        monto_inicial: null,
        pagos: undefined,
        lineas: [
          expect.objectContaining({
            stock_id: "S-VENTA",
            cantidad: 1,
            monto_unitario: 52000,
          }),
        ],
      })
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("actualiza por defecto el monto del pago hacia el total si no fue modificado, y no lo sobreescribe si fue modificado", async () => {
    mockCuentasApi.cuentaFavorita = null;
    mockInventarioApi.inventario = [{
      id: "S-1",
      productoId: "P-1",
      nombre: "Filtro de Aceite",
      codigo: "FLT-1",
      precioUnitario: 15000,
      costoUnitario: 8000,
      stockActual: 10,
    }];
    const onClose = vi.fn();

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="VENTA"
        onClose={onClose}
      />
    );

    await runPendingPromises();

    // Sin cuenta favorita, Registrar Pago se muestra de inmediato
    const montoInput = screen.getByTestId("pago-monto-0");
    const badge = screen.getByTestId("total-ingresado-badge");

    // Inicialmente total es 0
    expect(montoInput).toHaveValue(0);
    expect(badge).toHaveTextContent("Total ingresado: $0");

    // Seleccionar producto
    const stockInput = screen.getByTestId("operaciones-line-0-stock");
    await userEvent.type(stockInput, "S-1");
    await runPendingPromises();

    // El monto del pago se actualiza automáticamente al total (15000)
    expect(montoInput).toHaveValue(15000);
    expect(badge).toHaveTextContent("Total ingresado: $15.000");

    // Cambiar cantidad a 2 (total = 30000)
    const cantInput = screen.getByTestId("operaciones-line-0-cantidad");
    await userEvent.clear(cantInput);
    await userEvent.type(cantInput, "2");
    await runPendingPromises();

    // Se actualiza hacia el nuevo total
    expect(montoInput).toHaveValue(30000);
    expect(badge).toHaveTextContent("Total ingresado: $30.000");

    // Ahora el usuario modifica manualmente el monto a 20000
    await userEvent.clear(montoInput);
    await userEvent.type(montoInput, "20000");
    await runPendingPromises();

    expect(montoInput).toHaveValue(20000);
    expect(badge).toHaveTextContent("Total ingresado: $20.000");

    // Cambiar cantidad a 3 (total = 45000)
    const cantInputRefetched = screen.getByTestId("operaciones-line-0-cantidad");
    await userEvent.clear(cantInputRefetched);
    await userEvent.type(cantInputRefetched, "3");
    await runPendingPromises();

    // Como fue modificado manualmente, NO debe sobreescribirse
    expect(montoInput).toHaveValue(20000);
    expect(badge).toHaveTextContent("Total ingresado: $20.000");
  });

  it("en vista avanzada con cuenta favorita, sincroniza hacia el total y permite restaurar favorita tras modificar monto", async () => {
    mockCuentasApi.cuentaFavorita = {
      id: "C-FAV",
      nombre: "Banco Galicia",
      tipo: "BANCO",
      saldoActual: 50000,
      activo: true,
      favorita: true,
    };
    mockInventarioApi.inventario = [{
      id: "S-1",
      productoId: "P-1",
      nombre: "Aceite Motor",
      codigo: "OIL-1",
      precioUnitario: 10000,
      costoUnitario: 6000,
      stockActual: 20,
    }];
    const onClose = vi.fn();

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="VENTA"
        onClose={onClose}
      />
    );

    await runPendingPromises();

    // Desplegar vista avanzada
    const toggleBtn = screen.getByTestId("cobro-advanced-toggle");
    await userEvent.click(toggleBtn);
    await runPendingPromises();

    const montoInput = screen.getByTestId("pago-monto-0");
    const badge = screen.getByTestId("total-ingresado-badge");

    // Seleccionar producto
    const stockInput = screen.getByTestId("operaciones-line-0-stock");
    await userEvent.type(stockInput, "S-1");
    await runPendingPromises();

    // En vista avanzada se actualiza por defecto hacia el total (10000)
    expect(montoInput).toHaveValue(10000);
    expect(badge).toHaveTextContent("Total ingresado: $10.000");

    // Modificar monto manualmente
    await userEvent.clear(montoInput);
    await userEvent.type(montoInput, "5000");
    await runPendingPromises();
    expect(montoInput).toHaveValue(5000);

    // Colapsar a favorita y volver a desplegar: debe restaurar el total
    await userEvent.click(screen.getByTestId("cobro-advanced-toggle"));
    await runPendingPromises();
    await userEvent.click(screen.getByTestId("cobro-advanced-toggle"));
    await runPendingPromises();

    const restoredMontoInput = screen.getByTestId("pago-monto-0");
    expect(restoredMontoInput).toHaveValue(10000);
  });

  it("no permite confirmar si el input de entregar es mayor que el input de cantidad", async () => {
    mockInventarioApi.inventario = [{
      id: "S-1",
      nombre: "Batería 12V",
      codigo: "BAT-12",
      precioUnitario: 10000,
      costoUnitario: 6000,
      stockActual: 20,
    }];
    const onClose = vi.fn();

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="VENTA"
        initialCuentaId="C1"
        onClose={onClose}
      />
    );

    await runPendingPromises();

    // Seleccionar producto
    const stockInput = screen.getByTestId("operaciones-line-0-stock");
    await userEvent.type(stockInput, "S-1");
    await runPendingPromises();

    const submitBtn = screen.getByTestId("modal-submit");
    expect(submitBtn).not.toBeDisabled();

    // Establecer cantidad en 2
    const cantidadInput = screen.getByTestId("operaciones-line-0-cantidad");
    await userEvent.clear(cantidadInput);
    await userEvent.type(cantidadInput, "2");
    await runPendingPromises();

    expect(submitBtn).not.toBeDisabled();

    // Ingresar 5 en entregar (mayor a cantidad 2)
    const entregarInput = screen.getByTestId("operaciones-line-0-cantidad-entregar");
    await userEvent.clear(entregarInput);
    await userEvent.type(entregarInput, "5");
    await runPendingPromises();

    // Debe mostrar el error y deshabilitar el botón confirmar
    expect(screen.getByTestId("operacion-stock-entregar-error")).toBeInTheDocument();
    expect(entregarInput).toHaveAttribute("aria-invalid", "true");
    expect(submitBtn).toBeDisabled();

    // Al corregir el input para que no supere la cantidad (por ejemplo, 1)
    await userEvent.clear(entregarInput);
    await userEvent.type(entregarInput, "1");
    await runPendingPromises();

    expect(screen.queryByTestId("operacion-stock-entregar-error")).not.toBeInTheDocument();
    expect(entregarInput).toHaveAttribute("aria-invalid", "false");
    expect(submitBtn).not.toBeDisabled();
  });

  it("no permite confirmar si el input de recibir es mayor que el input de cantidad en una compra", async () => {
    mockInventarioApi.inventario = [{
      id: "S-1",
      nombre: "Batería 12V",
      codigo: "BAT-12",
      precioUnitario: 10000,
      costoUnitario: 6000,
      stockActual: 20,
    }];
    const onClose = vi.fn();

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="COMPRA"
        initialCuentaId="C1"
        onClose={onClose}
      />
    );

    await runPendingPromises();

    const stockInput = screen.getByTestId("operaciones-line-0-stock");
    await userEvent.type(stockInput, "S-1");
    await runPendingPromises();

    const submitBtn = screen.getByTestId("modal-submit");
    expect(submitBtn).not.toBeDisabled();

    // Ingresar 4 en recibir cuando cantidad es 1
    const recibirInput = screen.getByTestId("operaciones-line-0-cantidad-entregar");
    await userEvent.clear(recibirInput);
    await userEvent.type(recibirInput, "4");
    await runPendingPromises();

    expect(screen.getByTestId("operacion-stock-entregar-error")).toHaveTextContent("La cantidad a recibir no puede superar la cantidad pactada");
    expect(submitBtn).toBeDisabled();
  });

  it("permite vender sin stock físico inicializando entregar en 0 y bloquea si se intenta entregar sin stock", async () => {
    mockInventarioApi.inventario = [{
      id: "S-CERO",
      nombre: "Filtro Especial",
      codigo: "FE-00",
      precioUnitario: 5000,
      costoUnitario: 3000,
      stockActual: 0,
    }];
    const onClose = vi.fn();

    render(
      <OperacionCreateModal
        open
        talleres={[{ id: "T1", nombre: "Taller Centro" }]}
        initialTipo="VENTA"
        initialCuentaId="C1"
        onClose={onClose}
      />
    );

    await runPendingPromises();

    const stockInput = screen.getByTestId("operaciones-line-0-stock");
    await userEvent.type(stockInput, "S-CERO");
    await runPendingPromises();

    const cantidadInput = screen.getByTestId("operaciones-line-0-cantidad");
    const entregarInput = screen.getByTestId("operaciones-line-0-cantidad-entregar");
    const submitBtn = screen.getByTestId("modal-submit");

    // Al seleccionar producto con stock 0, entregar se inicializa en 0
    expect(entregarInput).toHaveValue(0);
    expect(submitBtn).not.toBeDisabled();

    // Cambiar cantidad a 3: entregar sigue en 0 y se permite confirmar
    await userEvent.clear(cantidadInput);
    await userEvent.type(cantidadInput, "3");
    await runPendingPromises();

    expect(entregarInput).toHaveValue(0);
    expect(submitBtn).not.toBeDisabled();
    expect(screen.queryByTestId("operacion-stock-fisico-error")).not.toBeInTheDocument();

    // Si el usuario ingresa 1 a entregar sin stock físico, debe mostrar el error exacto y deshabilitar
    await userEvent.clear(entregarInput);
    await userEvent.type(entregarInput, "1");
    await runPendingPromises();

    expect(screen.getByTestId("operacion-stock-fisico-error")).toHaveTextContent(
      "No hay stock físico suficiente en taller (0 u.) para entregar en este momento."
    );
    expect(submitBtn).toBeDisabled();
    expect(entregarInput).toHaveAttribute("aria-invalid", "true");

    // Al regresar a 0, se habilita nuevamente
    await userEvent.clear(entregarInput);
    await userEvent.type(entregarInput, "0");
    await runPendingPromises();

    expect(screen.queryByTestId("operacion-stock-fisico-error")).not.toBeInTheDocument();
    expect(submitBtn).not.toBeDisabled();
    expect(entregarInput).toHaveAttribute("aria-invalid", "false");
  });
});




