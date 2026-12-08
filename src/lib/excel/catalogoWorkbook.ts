import type { Cell, Worksheet, Workbook } from "exceljs";
import {
  CAMPOS_CATALOGO, MAX_CATALOGO_ARCHIVO, MAX_CATALOGO_FILAS, camposCatalogo,
  type CampoCatalogo, type FilaCatalogo, type MapeoCatalogo, type ValorCatalogo,
} from "./catalogoImportacion";

type ColumnaCatalogo = { indice: number; letra: string; encabezado: string; ejemplo: string };
export type HojaCatalogo = { hoja: Worksheet; columnas: ColumnaCatalogo[]; firma: string };

const alias: Partial<Record<CampoCatalogo, RegExp>> = {
  codigo: /^(codigo|sku) interno$/,
  codigoProveedor: /^(codigo proveedor|sku proveedor|referencia proveedor|pn|p n|part number|nro de parte)$/,
  nombre: /^(nombre del producto|articulo|producto)$/,
  compra: /^costo( unitario| de referencia)?$/,
  venta: /^(precio de venta|pvp)$/,
  categorias: /^categoria$/,
  stock: /^(stock|existencias?|cantidad|stock actual)$/,
  ubicacion: /^(ubicacion|ubicacion fisica|posicion|estante|estanteria|deposito)$/,
};

function normalizarEncabezado(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function prioridad(campo: CampoCatalogo, encabezado: string, proveedor: boolean): number {
  if (encabezado === normalizarEncabezado(CAMPOS_CATALOGO[campo])) return 3;
  if (alias[campo]?.test(encabezado)) return 2;
  if (proveedor && campo === "compra" && /^precio (unit|unitario|de lista( usd)?)$/.test(encabezado)) return 2;
  if (proveedor && campo === "nombre" && encabezado === "descripcion") return 1;
  return 0;
}

export function sugerirMapeo(hoja: HojaCatalogo, proveedor: boolean): MapeoCatalogo {
  const mapeo: MapeoCatalogo = {};
  for (const campo of camposCatalogo(proveedor)) {
    const candidatas = hoja.columnas.map((columna) => ({
      indice: columna.indice,
      prioridad: prioridad(campo, normalizarEncabezado(columna.encabezado), proveedor),
    })).filter((columna) => columna.prioridad > 0);
    const mejor = Math.max(...candidatas.map((columna) => columna.prioridad));
    const coincidencias = candidatas.filter((columna) => columna.prioridad === mejor);
    if (coincidencias.length === 1) mapeo[campo] = coincidencias[0].indice;
  }
  return mapeo;
}

export function inspeccionarCatalogo(workbook: Workbook): HojaCatalogo[] {
  return workbook.worksheets.flatMap((hoja) => {
    if (!hoja.actualRowCount) return [];
    const columnas: ColumnaCatalogo[] = [];
    for (let indice = 1; indice <= hoja.columnCount; indice++) {
      const celda = hoja.getRow(1).getCell(indice);
      if (celda.isMerged) continue;
      const encabezado = celda.text.trim();
      if (!encabezado) continue;
      let ejemplo = "";
      for (let fila = 2; fila <= Math.min(hoja.rowCount, 21) && !ejemplo; fila++) {
        ejemplo = hoja.getRow(fila).getCell(indice).text.trim().slice(0, 80);
      }
      columnas.push({ indice, letra: celda.address.replace(/\d+$/, ""), encabezado, ejemplo });
    }
    const firma = JSON.stringify(columnas.map((columna) => [columna.indice, normalizarEncabezado(columna.encabezado)]));
    return [{ hoja, columnas, firma }];
  });
}

export function validarEncabezados(hoja: HojaCatalogo, proveedor: boolean): void {
  if (hoja.columnas.length >= 2) return;
  const encabezado = normalizarEncabezado(hoja.columnas[0]?.encabezado ?? "");
  if (prioridad("codigo", encabezado, proveedor) || (proveedor && prioridad("codigoProveedor", encabezado, true))) return;
  throw new Error(`Los encabezados deben estar en la primera fila de «${hoja.hoja.name}». Quitá los títulos o las notas que estén antes.`);
}

export async function abrirCatalogo(archivo: File): Promise<HojaCatalogo[]> {
  if (!/\.xlsx$/i.test(archivo.name)) throw new Error("Seleccioná un archivo .xlsx.");
  if (archivo.size > MAX_CATALOGO_ARCHIVO) throw new Error("El archivo supera el límite de 8 MiB.");
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await archivo.arrayBuffer());
  } catch (cause) {
    throw new Error("No se pudo leer el archivo .xlsx.", { cause });
  }
  const hojas = inspeccionarCatalogo(workbook);
  if (!hojas.length) throw new Error("El archivo no contiene hojas con datos.");
  return hojas;
}

function leerCelda(celda: Cell, campo: CampoCatalogo): ValorCatalogo | undefined {
  const valor = celda.result ?? celda.value;
  if (valor == null) return undefined;
  if (typeof valor === "number") {
    if ((campo === "codigo" || campo === "codigoProveedor") && /^0+$/.test(celda.numFmt ?? "")) {
      return String(valor).padStart(celda.numFmt.length, "0");
    }
    return valor;
  }
  if (typeof valor === "string") return valor.trim() || undefined;
  if (typeof valor === "object" && ("richText" in valor || "hyperlink" in valor)) return celda.text.trim() || undefined;
  throw new Error(`${CAMPOS_CATALOGO[campo]} en ${celda.address} debe contener texto o un número. Revisá las fórmulas sin resultado guardado y los errores de Excel.`);
}

export function extraerFilas(hojas: HojaCatalogo[], mapeo: MapeoCatalogo, proveedor: boolean): FilaCatalogo[] {
  const asignadas = camposCatalogo(proveedor).filter((campo) => mapeo[campo] !== undefined);
  if (mapeo.codigo === undefined) throw new Error("Asigná una columna de código para identificar los productos.");
  const filas: FilaCatalogo[] = [];
  hojas.forEach((hoja, s) => {
    validarEncabezados(hoja, proveedor);
    hoja.hoja.eachRow((row, r) => {
      if (r === 1) return;
      const fila: FilaCatalogo = { s, r };
      try {
        for (const campo of asignadas) {
          const valor = leerCelda(row.getCell(mapeo[campo]!), campo);
          if (valor !== undefined) fila[campo] = valor;
        }
      } catch (error) {
        throw new Error(`Hoja «${hoja.hoja.name}», fila ${r}. ${(error as Error).message}`);
      }
      if (Object.keys(fila).length <= 2) return;
      filas.push(fila);
      if (filas.length > MAX_CATALOGO_FILAS) throw new Error(`El lote supera el límite de ${MAX_CATALOGO_FILAS.toLocaleString("es-AR")} filas.`);
    });
  });
  if (!filas.length) throw new Error("Las columnas asignadas no contienen datos para importar.");
  return filas;
}
