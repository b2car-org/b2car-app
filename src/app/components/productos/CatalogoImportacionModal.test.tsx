import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ExcelJS from "exceljs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeWorkbookBuffer } from "@/lib/excel/excelExportBuilder";
import CatalogoImportacionModal from "./CatalogoImportacionModal";

const TALLER_CENTRO = { id: "t1", nombre: "Taller Centro" };
const TALLER_NORTE = { id: "t2", nombre: "Taller Norte" };
const { tenant } = vi.hoisted(() => ({ tenant: { talleres: [] as { id: string; nombre: string }[] } }));
vi.mock("@/app/providers/TenantProvider", () => ({ useTenant: () => tenant }));

const proveedor = { id: "74a99a70-0d68-4e00-a746-ce5c4dbfbfa8", nombre: "Repuestos del Sur" };
const dataResponse = (data: unknown) => Response.json({ data });

async function subirExcel(cabeceras: (string | undefined)[], datos: (string | number)[], varias = false, masFilas: (string | number)[][] = []) {
  const excel = new ExcelJS.Workbook();
  for (const nombre of varias ? ["Taller Norte", "Taller Sur"] : ["Productos"]) {
    excel.addWorksheet(nombre).addRows([cabeceras, datos, ...masFilas]);
  }
  const bytes = await writeWorkbookBuffer(excel);
  const archivo = new File([bytes], "catalogo.xlsx");
  // ExcelJS's Node entry point runs outside JSDOM's ArrayBuffer realm.
  Object.defineProperty(archivo, "arrayBuffer", { value: async () => Buffer.from(new Uint8Array(bytes)) });
  fireEvent.change(screen.getByLabelText("Archivo Excel (.xlsx)"), { target: { files: [archivo] } });
  await screen.findByRole("button", { name: "Revisar carga" });
  await waitFor(() => expect(screen.getByRole("button", { name: "Revisar carga" })).toBeEnabled());
}

function elegirOpcion(campo: string, opcion: string) {
  fireEvent.click(screen.getByRole("button", { name: campo }));
  fireEvent.click(screen.getByRole("option", { name: opcion }));
}

describe("Modal de importación de catálogos", () => {
  beforeEach(() => { tenant.talleres = [TALLER_CENTRO]; });
  afterEach(() => vi.unstubAllGlobals());

  it("revisa todas las hojas compatibles en ARS, vuelve al mapeo y confirma en un request", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({ filas: [{ indices: [0, 1], codigo: "0001", revision: "revision" }], puedeCopiar: false }))
      .mockResolvedValueOnce(dataResponse({ filas: [{ indices: [0, 1], codigo: "0001", revision: "revision" }], puedeCopiar: false }))
      .mockResolvedValueOnce(dataResponse({ altas: 0, cambios: 0, vinculos: 0, sinCambios: 1, ventaCero: [], costos: [] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Descargar catálogo general" })).toHaveAttribute("href", "/api/catalogo-productos");
    const pasos = within(screen.getByRole("list", { name: "Pasos de la importación" }));
    expect(pasos.getAllByRole("listitem")).toHaveLength(4);
    expect(pasos.getByText("Archivo")).toHaveAttribute("aria-current", "step");
    await subirExcel(["Código", "Nombre", "Físico", "Precio Compra"], ["0001", "Filtro", 24, 10], true);
    expect(pasos.getByText("Columnas")).toHaveAttribute("aria-current", "step");
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    expect(await screen.findByText("Taller Norte, fila 2 · Taller Sur, fila 2")).toBeVisible();
    expect(pasos.getByText("Revisión")).toHaveAttribute("aria-current", "step");
    fireEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.getByText("catalogo.xlsx")).toBeVisible();
    expect(screen.getByRole("button", { name: "Código" })).toHaveTextContent("A · Código");
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar carga" }));
    expect(await screen.findByText("Carga confirmada.")).toBeVisible();
    expect(pasos.getByText("Resultado")).toHaveAttribute("aria-current", "step");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const body = JSON.parse(fetchMock.mock.calls[2][1].body);
    expect(body).toMatchObject({ accion: "confirmar", moneda: "ARS", revisiones: { 0: "revision" }, filas: [
      { s: 0, r: 2, codigo: "0001", nombre: "Filtro", compra: 10 }, { s: 1, r: 2, codigo: "0001", nombre: "Filtro", compra: 10 },
    ] });
    expect(screen.queryByRole("button", { name: /Usar estos costos/ })).not.toBeInTheDocument();
  });

  it("solo ofrece columnas con encabezado y conserva los mapeos compartidos al volver de la revisión", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(dataResponse({ filas: [{ indices: [0], codigo: "0001", revision: "revision" }], puedeCopiar: false }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", undefined, "Detalle", " "], ["0001", "sin encabezado", "Filtro", "solo espacios"]);

    fireEvent.click(screen.getByRole("button", { name: "Nombre" }));
    expect(screen.getAllByRole("option").map((opcion) => opcion.textContent)).toEqual([
      "No importar", "A · Código · 0001", "C · Detalle · Filtro",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "C · Detalle · Filtro" }));
    elegirOpcion("Descripción", "C · Detalle · Filtro");
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    fireEvent.click(await screen.findByRole("button", { name: "Volver" }));
    expect(screen.getByRole("button", { name: "Nombre" })).toHaveTextContent("C · Detalle");
    expect(screen.getByRole("button", { name: "Descripción" })).toHaveTextContent("C · Detalle");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).filas).toEqual([
      { s: 0, r: 2, codigo: "0001", nombre: "Filtro", descripcion: "Filtro" },
    ]);
  });

  it("muestra la moneda y la cotización junto al selector de Precio Compra cuando corresponden", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(dataResponse({ venta: 1660 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", "Importe"], ["0001", 10]);

    const compra = within(screen.getByRole("group", { name: "Asignación de Precio Compra" }));
    expect(compra.queryByRole("button", { name: "Moneda del costo" })).not.toBeInTheDocument();
    elegirOpcion("Precio Compra", "B · Importe · 10");
    expect(compra.getByRole("button", { name: "Moneda del costo" })).toHaveTextContent("ARS");
    expect(compra.queryByLabelText("Cotización (ARS por USD)")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    elegirOpcion("Moneda del costo", "USD · Dólares");
    await waitFor(() => expect(compra.getByLabelText("Cotización (ARS por USD)")).toHaveValue("1660"));
    elegirOpcion("Precio Compra", "No importar");
    expect(compra.queryByRole("button", { name: "Moneda del costo" })).not.toBeInTheDocument();
    expect(compra.queryByLabelText("Cotización (ARS por USD)")).not.toBeInTheDocument();
  });

  it("precarga la venta de DolarApi, muestra el cambio general y reintenta con la misma clave", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({ venta: 1660, compra: 1640, fecha: "2026-12-07T14:32:00.000Z" }))
      .mockResolvedValueOnce(dataResponse({ filas: [{ indices: [0], codigo: "0001", compra: [0, 92865.68], venta: [20, 30], revision: "revision" }], puedeCopiar: true }))
      .mockRejectedValueOnce(new Error("Respuesta perdida"))
      .mockResolvedValueOnce(dataResponse({ altas: 0, cambios: 1, vinculos: 0, sinCambios: 0, ventaCero: [], costos: [] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal proveedor={proveedor} onClose={vi.fn()} />);
    expect(screen.getByRole("heading", { name: `Importar listado de ${proveedor.nombre}` })).toBeVisible();
    await subirExcel(["Código", "Código proveedor", "Precio de Lista USD", "Precio Venta"], ["0001", "PN001", 55.943181, 30]);
    expect(screen.getByRole("note")).toHaveTextContent("Precio de venta general");
    elegirOpcion("Moneda del costo", "USD · Dólares");
    await waitFor(() => expect(screen.getByLabelText(/Cotización \(ARS por USD\)/)).toHaveValue("1660"));
    expect(screen.queryByText(/Los costos se convertirán a pesos/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dólar blue vendedor de DolarApi/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    expect(await screen.findByText(/^Costo del proveedor/)).toHaveTextContent("Costo del proveedor $0 → $92.865,68 (USD 55,94)");
    expect(screen.getByText(/^Precio de venta general \$20/)).toHaveTextContent("Precio de venta general $20 → $30");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar carga" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Reintentá la confirmación");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar carga" }));
    expect(await screen.findByText("Carga confirmada.")).toBeVisible();
    expect(fetchMock.mock.calls[2][1].body).toBe(fetchMock.mock.calls[3][1].body);
    expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toMatchObject({
      moneda: "USD", cotizacion: 1660, proveedorId: proveedor.id, filas: [{ compra: 55.943181 }],
    });
  });

  it("marca con un asterisco rojo solo las columnas obligatorias", async () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", "Nombre", "Marca"], ["0001", "Filtro", "Bosch"]);

    for (const campo of ["Código", "Nombre"]) {
      const asterisco = within(screen.getByText(campo, { selector: "label" })).getByText("*");
      expect(asterisco).toHaveAttribute("aria-hidden", "true");
      expect(asterisco).toHaveStyle({ color: "rgb(221, 0, 0)" });
    }
    expect(within(screen.getByText("Marca", { selector: "label" })).queryByText("*")).not.toBeInTheDocument();
    expect(within(screen.getByText("Precio Compra", { selector: "label" })).queryByText("*")).not.toBeInTheDocument();
  });

  it("muestra como máximo 2 decimales en el monto original en USD del precio de venta", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({ venta: 1660 }))
      .mockResolvedValueOnce(dataResponse({
        filas: [{ indices: [0], codigo: "0001", venta: [0, 70747.54], revision: "revision" }], puedeCopiar: false,
      }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", "Precio Compra", "Importe"], ["0001", 10, 42.619]);

    elegirOpcion("Precio Venta", "C · Importe · 42.619");
    elegirOpcion("Moneda de venta", "USD · Dólares");
    await waitFor(() => expect(screen.getByLabelText(/Cotización de venta/)).toHaveValue("1660"));
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    expect(await screen.findByText(/^Precio de venta general/)).toHaveTextContent("Precio de venta general $0 → $70.747,54 (USD 42,62)");
  });

  it("importa Precio Venta en USD sin cambiar la moneda de Precio Compra", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({ venta: 1660 }))
      .mockResolvedValueOnce(dataResponse({
        filas: [{ indices: [0], codigo: "0001", venta: [20, 33000], revision: "revision" }], puedeCopiar: false,
      }))
      .mockResolvedValueOnce(dataResponse({ altas: 0, cambios: 1, vinculos: 0, sinCambios: 0, ventaCero: [], costos: [] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", "Precio Compra", "Importe"], ["0001", 10, 20]);

    const venta = within(screen.getByRole("group", { name: "Asignación de Precio Venta" }));
    expect(venta.queryByRole("button", { name: "Moneda de venta" })).not.toBeInTheDocument();
    elegirOpcion("Precio Venta", "C · Importe · 20");
    expect(venta.getByRole("button", { name: "Moneda de venta" })).toHaveTextContent("ARS");
    expect(venta.queryByLabelText(/Cotización de venta/)).not.toBeInTheDocument();
    elegirOpcion("Moneda de venta", "USD · Dólares");
    const cotizacion = venta.getByLabelText(/Cotización de venta/);
    await waitFor(() => expect(cotizacion).toHaveValue("1660"));
    fireEvent.change(cotizacion, { target: { value: "1650" } });
    elegirOpcion("Precio Venta", "No importar");
    expect(venta.queryByRole("button", { name: "Moneda de venta" })).not.toBeInTheDocument();
    expect(venta.queryByLabelText(/Cotización de venta/)).not.toBeInTheDocument();
    elegirOpcion("Precio Venta", "C · Importe · 20");
    expect(screen.getByRole("button", { name: "Moneda del costo" })).toHaveTextContent("ARS");

    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    expect(await screen.findByText(/^Precio de venta general \$20/)).toHaveTextContent(/33\.000.*USD 20/);
    fireEvent.click(screen.getByRole("button", { name: "Confirmar carga" }));
    expect(await screen.findByText("Carga confirmada.")).toBeVisible();
    for (const [, request] of fetchMock.mock.calls.slice(1)) {
      expect(JSON.parse(request.body)).toMatchObject({ moneda: "ARS", cotizacionVenta: 1650, filas: [{ compra: 10, venta: 20 }] });
    }
  });

  it.each([true, false])("acepta cotización manual si DolarApi falla o llega tarde (%s)", async (falla) => {
    let responder: (response: Response) => void = () => {};
    const fetchMock = vi.fn().mockReturnValueOnce(new Promise<Response>((resolve) => { responder = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal proveedor={proveedor} onClose={vi.fn()} />);
    await subirExcel(["Código", "PN", "Precio Unit"], ["0001", "001", 10]);
    elegirOpcion("Moneda del costo", "USD · Dólares");
    if (falla) {
      responder(Response.json({ error: "DolarApi no disponible" }, { status: 502 }));
      expect(await screen.findByRole("status")).toHaveTextContent("Ingresá la cotización manualmente");
    }
    fireEvent.change(screen.getByLabelText(/Cotización \(ARS por USD\)/), { target: { value: "1.650" } });
    if (!falla) await act(async () => { responder(dataResponse({ venta: 1660 })); });
    expect(screen.getByLabelText(/Cotización \(ARS por USD\)/)).toHaveValue("1.650");
  });

  it("muestra los errores por origen y no permite confirmar si todas las filas tienen error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(dataResponse({
      filas: [{ indices: [0], codigo: "0001", error: "Corregí el precio." }],
      puedeCopiar: false,
    })));
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", "Precio Compra"], ["0001", "no disponible"]);
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    expect(await screen.findByText("Corregí el precio.")).toBeVisible();
    expect(screen.getByText("Productos, fila 2")).toBeVisible();
    expect(screen.getByRole("button", { name: "Filtrar filas" })).toHaveTextContent("Con errores");
    expect(screen.getByText(/Todas las filas tienen errores, así que no hay nada para importar/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Confirmar carga" })).toBeDisabled();
  });

  it("separa por fila los errores sin código aunque lleguen agrupados", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(dataResponse({
      filas: [{ indices: [0, 1], error: "Falta el código interno." }],
      puedeCopiar: false,
    })));
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", "Nombre"], ["", "Filtro"], false, [["", "Bujía"]]);
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    expect(await screen.findByText("Productos, fila 2")).toBeVisible();
    expect(screen.getByText("Productos, fila 3")).toBeVisible();
    expect(screen.getByText(/Filtro/)).toBeVisible();
    expect(screen.getByText(/Bujía/)).toBeVisible();
  });

  it("ignora las filas con error y confirma el resto del lote sin enviar su huella", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({
        filas: [
          { indices: [0], codigo: "0001", error: "Corregí el precio." },
          { indices: [1], codigo: "0002", alta: true, revision: "revision-2" },
        ],
        puedeCopiar: false,
      }))
      .mockResolvedValueOnce(dataResponse({ altas: 1, cambios: 0, vinculos: 0, sinCambios: 0, ventaCero: [], costos: [] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", "Nombre", "Precio Compra"], ["0001", "Filtro", "no disponible"], false, [["0002", "Bujía", 10]]);
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    expect(await screen.findByText("La fila con error no se subirá.")).toBeVisible();
    expect(screen.getByText(/Los demás productos serán cargados/)).toBeVisible();
    expect(screen.getByText(/Podés volver a seleccionar las columnas o actualizar el Excel para corregir los errores/)).toBeVisible();
    expect(screen.queryByText(/Corregí las filas marcadas/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Filtrar filas" }));
    expect(screen.getAllByRole("option").map((opcion) => opcion.textContent)).toEqual([
      "Todas las filas", "Actualizaciones", "Productos nuevos", "Sin cambios", "Con errores",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "Todas las filas" }));

    fireEvent.click(screen.getByRole("button", { name: "Confirmar carga" }));
    expect(await screen.findByText("Carga confirmada.")).toBeVisible();
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.revisiones).toEqual({ 1: "revision-2" });
    expect(body.filas).toHaveLength(2);
  });

  it("con una sola sucursal configura el stock de los productos nuevos sin preguntar y no lista las altas con venta en cero", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({
        filas: [{ indices: [0], codigo: "0001", alta: true, vinculo: true, revision: "revision-1" }],
        puedeCopiar: false,
      }))
      .mockResolvedValueOnce(dataResponse({
        altas: 1, cambios: 0, vinculos: 1, sinCambios: 0, ventaCero: ["0001"], costos: [],
        stock: { configurados: 1, fallidos: 0 },
      }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal proveedor={proveedor} onClose={vi.fn()} />);
    await subirExcel(["Código", "Código proveedor", "Nombre"], ["0001", "PN1", "Filtro"]);
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    expect(await screen.findByRole("button", { name: "Confirmar carga" })).toBeEnabled();
    expect(screen.queryByText("Sucursales que usarán los productos nuevos")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar carga" }));
    expect(await screen.findByText("Se configuró 1 stock.")).toBeVisible();
    expect(screen.queryByText(/precio de venta de \$0/)).not.toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ altas: ["0001"], tallerIds: ["t1"] });
  });

  it("con varias sucursales exige elegir al menos una para confirmar las altas", async () => {
    tenant.talleres = [TALLER_CENTRO, TALLER_NORTE];
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({
        filas: [{ indices: [0], codigo: "0001", alta: true, vinculo: true, revision: "revision-1" }],
        puedeCopiar: false,
      }))
      .mockResolvedValueOnce(dataResponse({
        altas: 1, cambios: 0, vinculos: 1, sinCambios: 0, ventaCero: [], costos: [],
        stock: { configurados: 1, fallidos: 0 },
      }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal proveedor={proveedor} onClose={vi.fn()} />);
    await subirExcel(["Código", "Código proveedor", "Nombre"], ["0001", "PN1", "Filtro"]);
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));

    const confirmar = await screen.findByRole("button", { name: "Confirmar carga" });
    const selector = screen.getByLabelText("Sucursales donde configurar los productos nuevos");
    expect(confirmar).toBeDisabled();
    expect(screen.getByText("Elegí al menos una sucursal para continuar.")).toBeVisible();

    fireEvent.click(selector);
    fireEvent.click(screen.getByRole("checkbox", { name: "Taller Norte" }));
    expect(confirmar).toBeEnabled();
    expect(screen.queryByText("Elegí al menos una sucursal para continuar.")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(confirmar).toBeDisabled();

    fireEvent.click(selector);
    fireEvent.click(screen.getByRole("checkbox", { name: "Taller Norte" }));
    fireEvent.click(confirmar);
    expect(await screen.findByText("Carga confirmada.")).toBeVisible();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ altas: ["0001"], tallerIds: ["t2"] });
  });

  it("con una sola sucursal carga la ubicación sin preguntar sucursal y muestra el resultado", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({
        filas: [{ indices: [0], codigo: "0001", revision: "revision-1" }],
        puedeCopiar: false,
      }))
      .mockResolvedValueOnce(dataResponse({
        altas: 0, cambios: 0, vinculos: 0, sinCambios: 1, ventaCero: [], costos: [],
        ubicacion: { actualizados: 1, fallidos: 0 },
      }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", "Nombre", "Ubicación"], ["0001", "Filtro", "Estante A-1"]);

    expect(screen.getByRole("button", { name: "Ubicación" })).toHaveTextContent("C · Ubicación");
    expect(screen.queryByRole("button", { name: "Sucursal de la ubicación" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar carga" }));
    expect(await screen.findByText("Se actualizó 1 ubicación.")).toBeVisible();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
      tallerUbicacionId: "t1",
      filas: [{ s: 0, r: 2, codigo: "0001", nombre: "Filtro", ubicacion: "Estante A-1" }],
    });
  });

  it("con varias sucursales permite elegir el taller de la ubicación cuando se mapea la columna", async () => {
    tenant.talleres = [TALLER_CENTRO, TALLER_NORTE];
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({
        filas: [{ indices: [0], codigo: "0001", revision: "revision-1" }],
        puedeCopiar: false,
      }))
      .mockResolvedValueOnce(dataResponse({
        altas: 0, cambios: 0, vinculos: 0, sinCambios: 1, ventaCero: [], costos: [],
        ubicacion: { actualizados: 1, fallidos: 0 },
      }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal onClose={vi.fn()} />);
    await subirExcel(["Código", "Nombre", "Ubicación"], ["0001", "Filtro", "Estante B-2"]);

    expect(screen.getByRole("button", { name: "Sucursal de la ubicación" })).toHaveTextContent("Taller Centro");
    elegirOpcion("Sucursal de la ubicación", "Taller Norte");

    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar carga" }));
    expect(await screen.findByText("Se actualizó 1 ubicación.")).toBeVisible();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
      tallerUbicacionId: "t2",
      filas: [{ s: 0, r: 2, codigo: "0001", nombre: "Filtro", ubicacion: "Estante B-2" }],
    });
  });

  it("con varias sucursales no exige elegir sucursales si no hay productos nuevos", async () => {
    tenant.talleres = [TALLER_CENTRO, TALLER_NORTE];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(dataResponse({
      filas: [{ indices: [0], codigo: "0001", revision: "revision-1" }], puedeCopiar: false,
    })));
    render(<CatalogoImportacionModal proveedor={proveedor} onClose={vi.fn()} />);
    await subirExcel(["Código", "Código proveedor", "Nombre"], ["0001", "PN1", "Filtro"]);
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));

    expect(await screen.findByRole("button", { name: "Confirmar carga" })).toBeEnabled();
    expect(screen.queryByText("Sucursales que usarán los productos nuevos")).not.toBeInTheDocument();
  });

  it("filtra por tipo de fila, busca en todo el listado y pagina de a 10 filas", async () => {
    const codigos = Array.from({ length: 13 }, (_, i) => String(i + 1).padStart(4, "0"));
    const estados: Record<string, unknown>[] = [
      { error: "Corregí el precio." },
      { alta: true, vinculo: true },
      { vinculo: true, campos: ["codigoProveedor"] },
      { campos: ["nombre"] },
    ];
    const filas = codigos.map((codigo, indice) => ({ indices: [indice], codigo, ...estados[indice] }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(dataResponse({ filas, puedeCopiar: false })));
    render(<CatalogoImportacionModal proveedor={proveedor} onClose={vi.fn()} />);
    await subirExcel(["Código", "Código proveedor", "Nombre"], ["0001", "PN1", "Filtro"],
      false, codigos.slice(1).map((codigo, i) => [codigo, `PN${i + 2}`, codigo === "0013" ? "Bujía" : `Producto ${codigo}`]));
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    const codigosVisibles = () => screen.queryAllByText(/^\d{4}$/).map((nodo) => nodo.textContent);
    const filtrar = (opcion: string) => elegirOpcion("Filtrar filas", opcion);

    await screen.findByText("La fila con error no se subirá.");
    expect(screen.getByRole("button", { name: "Filtrar filas" })).toHaveTextContent("Con errores");
    expect(codigosVisibles()).toEqual(["0001"]);

    fireEvent.click(screen.getByRole("button", { name: "Filtrar filas" }));
    expect(screen.getAllByRole("option").map((opcion) => opcion.textContent)).toEqual([
      "Todas las filas", "Actualizaciones", "Productos nuevos", "Se asignan al proveedor", "Sin cambios", "Con errores",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "Todas las filas" }));
    expect(codigosVisibles()).toEqual(codigos.slice(0, 10));
    expect(screen.getByText("1 de 2")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(codigosVisibles()).toEqual(codigos.slice(10));

    filtrar("Productos nuevos");
    expect(codigosVisibles()).toEqual(["0002"]);
    filtrar("Se asignan al proveedor");
    expect(codigosVisibles()).toEqual(["0002", "0003"]);
    filtrar("Actualizaciones");
    expect(codigosVisibles()).toEqual(["0004"]);
    filtrar("Sin cambios");
    expect(codigosVisibles()).toEqual(codigos.slice(4));

    filtrar("Todas las filas");
    const buscador = screen.getByRole("textbox", { name: "Buscar en la revisión" });
    fireEvent.change(buscador, { target: { value: "BUJIA" } });
    expect(codigosVisibles()).toEqual(["0013"]);
    fireEvent.change(buscador, { target: { value: "pn3" } });
    expect(codigosVisibles()).toEqual(["0003"]);
    fireEvent.change(buscador, { target: { value: "zzz" } });
    expect(screen.getByText("No hay filas que coincidan con la búsqueda.")).toBeVisible();

    fireEvent.change(buscador, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    fireEvent.change(buscador, { target: { value: "0001" } });
    expect(codigosVisibles()).toEqual(["0001"]);
    filtrar("Actualizaciones");
    expect(screen.getByText("No hay filas que coincidan con la búsqueda.")).toBeVisible();
  });

  it("permite escoger los costos a copiar después de confirmar una carga de proveedor", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(dataResponse({ filas: [{ indices: [0], codigo: "001", revision: "revision" }], puedeCopiar: true }))
      .mockResolvedValueOnce(dataResponse({
        altas: 0, cambios: 2, vinculos: 0, sinCambios: 0, ventaCero: [],
        costos: [{ id: "uno", codigo: "001", actual: 10, nuevo: 15 }, { id: "dos", codigo: "002", actual: 10, nuevo: 0 }],
      }))
      .mockResolvedValueOnce(dataResponse({ actualizados: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CatalogoImportacionModal proveedor={proveedor} onClose={vi.fn()} />);
    await subirExcel(["Código", "PN", "Precio Unit"], ["0001", "001", 15]);
    fireEvent.click(screen.getByRole("button", { name: "Revisar carga" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar carga" }));
    fireEvent.click(await screen.findByRole("button", { name: "Usar estos costos en el catálogo general" }));
    expect(screen.getByRole("checkbox", { name: "001" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "002" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "001" }));
    expect(screen.getByRole("button", { name: "Confirmar copia" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "002" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar copia" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Se actualizó 1 costo general.");
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toMatchObject({
      accion: "copiar", items: [{ id: "dos", actual: 10 }],
    });
  });
});
