// @vitest-environment node
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { extraerFilas, inspeccionarCatalogo, sugerirMapeo, validarEncabezados } from "./catalogoWorkbook";
import { MAX_CATALOGO_FILAS, codificarCategorias, leerCategorias } from "./catalogoImportacion";

describe("Excel de catálogo", () => {
  it.each(["Precio Unit", "Precio de Lista USD"])("sugiere PN, Descripción y %s sin confundir código ni venta", (precio) => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Lista externa");
    sheet.addRows([["Código", "PN", "Descripción", precio, "ALIAS", "Reemplazo"], ["0001", "00102", "Filtro", 10, "ABC", "DEF"]]);
    const hojas = inspeccionarCatalogo(workbook);
    const mapeo = sugerirMapeo(hojas[0], true);
    expect(mapeo).toEqual({ codigo: 1, codigoProveedor: 2, nombre: 3, compra: 4 });
    expect(extraerFilas(hojas, mapeo, true)).toEqual([{ s: 0, r: 2, codigo: "0001", codigoProveedor: "00102", nombre: "Filtro", compra: 10 }]);
  });

  it("distingue encabezados duplicados, ignora columnas de stock y conserva vacío y cero", () => {
    const workbook = new ExcelJS.Workbook();
    for (const nombre of ["Taller A", "Taller B"]) {
      const sheet = workbook.addWorksheet(nombre);
      sheet.addRows([["Código", "Nombre", "Precio Compra", "Precio Compra", "Físico"], ["0001", "Bujía", 100, 0, 7], ["0002", "Filtro", 200, undefined, 11]]);
    }
    const hojas = inspeccionarCatalogo(workbook);
    const mapeo = sugerirMapeo(hojas[0], false);
    expect(hojas[0].firma).toBe(hojas[1].firma);
    expect(hojas[0].columnas.slice(2, 4).map(({ letra }) => letra)).toEqual(["C", "D"]);
    expect(mapeo).toEqual({ codigo: 1, nombre: 2 });
    expect(extraerFilas(hojas, { ...mapeo, compra: 4 }, false)).toEqual([
      { s: 0, r: 2, codigo: "0001", nombre: "Bujía", compra: 0 }, { s: 0, r: 3, codigo: "0002", nombre: "Filtro" },
      { s: 1, r: 2, codigo: "0001", nombre: "Bujía", compra: 0 }, { s: 1, r: 3, codigo: "0002", nombre: "Filtro" },
    ]);
  });

  it("omite encabezados vacíos y permite procesar la misma columna en varios campos", () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Lista").addRows([
      ["Código", "   ", "Detalle", undefined, "Precio"],
      ["001", "sin encabezado", "Filtro", "sin encabezado", 10],
    ]);
    const hojas = inspeccionarCatalogo(workbook);
    expect(hojas[0].columnas.map(({ letra, encabezado }) => [letra, encabezado])).toEqual([
      ["A", "Código"], ["C", "Detalle"], ["E", "Precio"],
    ]);
    expect(extraerFilas(hojas, { codigo: 1, nombre: 3, descripcion: 3, compra: 5, venta: 5 }, false)).toEqual([
      { s: 0, r: 2, codigo: "001", nombre: "Filtro", descripcion: "Filtro", compra: 10, venta: 10 },
    ]);
  });

  it("rechaza títulos antes de los encabezados y lotes por encima del límite", () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Lista externa");
    sheet.addRows([["Lista de repuestos diciembre"], ["PN", "Descripción", "Precio Unit"], ["0001", "Filtro", 1]]);
    expect(() => validarEncabezados(inspeccionarCatalogo(workbook)[0], true)).toThrow("primera fila");

    const grande = new ExcelJS.Workbook();
    const lote = grande.addWorksheet("Lote");
    lote.addRow(["Código", "Nombre"]);
    for (let fila = 0; fila <= MAX_CATALOGO_FILAS; fila++) lote.addRow([String(fila), "Filtro"]);
    expect(() => extraerFilas(inspeccionarCatalogo(grande), { codigo: 1, nombre: 2 }, false)).toThrow("límite");
  });

  it("conserva nombres de categorías previos que contienen separadores", () => {
    const categorias = ["Frenos", "Categoría anterior; especial", "A\\B"];
    expect(leerCategorias(codificarCategorias(categorias))).toEqual(categorias);
  });
});
