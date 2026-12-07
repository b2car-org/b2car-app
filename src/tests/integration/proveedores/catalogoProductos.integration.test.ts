import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/catalogo-productos/route";
import { POST as prepararCompra } from "@/app/api/operaciones/producto-compra/route";
import { extraerFilas, inspeccionarCatalogo, sugerirMapeo } from "@/lib/excel/catalogoWorkbook";
import type { LoteCatalogo, ResultadoCatalogo, RevisionCatalogo } from "@/lib/excel/catalogoImportacion";
import { SEED, testClient } from "@/tests/integration";
import { crearOperacionViaRoute } from "../helpers/routeDrivers";
import { dadoQueExisteUnProductoConStock } from "../helpers/stockHelpers";

const URL = "http://localhost/api/catalogo-productos";

function request(url: string, body: object) {
  return new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function descargar(proveedorId?: string) {
  const response = await GET(new Request(proveedorId ? `${URL}?proveedorId=${proveedorId}` : URL));
  expect(response.status).toBe(200);
  const excel = new ExcelJS.Workbook();
  await excel.xlsx.load(await response.arrayBuffer());
  return excel;
}

async function importar(excel: ExcelJS.Workbook, proveedorId: string | null, codigo: string, cotizacion?: number) {
  const hojas = inspeccionarCatalogo(excel);
  const proveedor = proveedorId !== null;
  const lote: LoteCatalogo = {
    proveedorId, hojas: hojas.map(({ hoja }) => hoja.name), moneda: cotizacion ? "USD" : "ARS", cotizacion,
    filas: extraerFilas(hojas, sugerirMapeo(hojas[0], proveedor), proveedor).filter((fila) => fila.codigo === codigo),
  };
  const revision = await POST(request(URL, { ...lote, accion: "revisar" }));
  expect(revision.status).toBe(200);
  const vista: RevisionCatalogo = (await revision.json()).data;
  expect(vista.filas).toHaveLength(1);
  expect(vista.filas[0].error).toBeUndefined();
  const confirmacion = await POST(request(URL, {
    ...lote, accion: "confirmar", clave: crypto.randomUUID(),
    revisiones: Object.fromEntries(vista.filas.map((fila) => [fila.indices[0], fila.revision])),
  }));
  expect(confirmacion.status).toBe(200);
  const resultado: ResultadoCatalogo = (await confirmacion.json()).data;
  return { vista, resultado };
}

describe("Carga de Excel a través de la API y Supabase", () => {
  it("reimporta un catálogo general y un inventario de dos talleres sin modificar stock ni historial", async () => {
    const codigo = `CAT-${crypto.randomUUID()}`.toUpperCase();
    const { stockId } = await dadoQueExisteUnProductoConStock({ producto: { codigo }, stock: { cantidad: 0 } });
    const compra = await crearOperacionViaRoute({
      tipo: "COMPRA", taller_id: SEED.tallerId, idempotency_key: crypto.randomUUID(),
      lineas: [{ stock_id: stockId, cantidad: 5, monto_unitario: 0, delta_cantidad: 5 }],
    });
    expect(compra.status).toBe(201);
    const leerStock = () => testClient.from("stocks").select("*").eq("id", stockId).single().throwOnError();
    const leerHistorial = () => testClient.from("operaciones_movimiento_stock").select("*").eq("stock_id", stockId).order("id").throwOnError();
    const stockOriginal = (await leerStock()).data;
    const historialOriginal = (await leerHistorial()).data;
    expect(historialOriginal).not.toHaveLength(0);

    const excel = await descargar();
    excel.worksheets[0].eachRow((fila) => {
      if (fila.getCell(1).value === codigo) fila.getCell(7).value = 120;
    });
    expect((await importar(excel, null, codigo)).resultado.cambios).toBe(1);

    const inventario = new ExcelJS.Workbook();
    for (const nombre of ["Taller A", "Taller B"]) {
      inventario.addWorksheet(nombre).addRows([
        ["Código", "Nombre", "Físico", "Disponible", "Reservado", "Pendiente", "Precio Compra", "Precio Venta"],
        [codigo, "Aceite 5W30", 999, 999, 0, 0, 150, 6500],
      ]);
    }
    const { vista, resultado } = await importar(inventario, null, codigo);
    expect(vista.filas[0]).toMatchObject({ indices: [0, 1], compra: [120, 150] });
    expect(resultado.cambios).toBe(1);
    expect((await leerStock()).data).toEqual(stockOriginal);
    expect((await leerHistorial()).data).toEqual(historialOriginal);
  });

  it("importa USD solo a un proveedor y conserva los dos costos disponibles para una nueva compra", async () => {
    const codigo = `CAT-${crypto.randomUUID()}`.toUpperCase();
    const { productoId, stockId } = await dadoQueExisteUnProductoConStock({ producto: { codigo, costo_unitario: 200 } });
    const excel = new ExcelJS.Workbook();
    excel.addWorksheet("Lista USD").addRows([["Código interno", "PN", "Descripción", "Precio de Lista USD"], [codigo, "0091", "Filtro", 10]]);
    const { vista, resultado } = await importar(excel, SEED.proveedorId, codigo, 1660);
    expect(vista.filas[0].compra).toEqual([0, 16600]);
    expect(resultado.costos).toEqual([{ id: productoId, codigo, actual: 200, nuevo: 16600 }]);
    const lista = await descargar(SEED.proveedorId);
    const hoja = inspeccionarCatalogo(lista)[0];
    const fila = extraerFilas([hoja], sugerirMapeo(hoja, true), true).find((item) => item.codigo === codigo);
    expect(fila).toMatchObject({ codigoProveedor: "0091", compra: 16600 });
    expect(sugerirMapeo(hoja, true).venta).toBeUndefined();

    const compra = await prepararCompra(request("http://localhost/api/operaciones/producto-compra", {
      tallerId: SEED.tallerId, proveedorId: SEED.proveedorId, productoId, modo: "vincular",
    }));
    expect(compra.status).toBe(200);
    expect((await compra.json()).data).toMatchObject({ stockId, costoUnitario: 200, costoReferencia: 16600 });
  });
});
