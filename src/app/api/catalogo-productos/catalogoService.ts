import type { SupabaseClient } from "@supabase/supabase-js";
import { buildMultiSheetWorkbook, type ExcelColumnDef } from "@/lib/excel/excelExportBuilder";
import {
  CAMPOS_CATALOGO, camposCatalogo, codificarCategorias, leerCategorias, parsearMontoCatalogo,
  type CampoCatalogo, type FilaCatalogo, type LoteCatalogo, type RevisionCatalogo, type ResultadoCatalogo, type CostoCopiable,
} from "@/lib/excel/catalogoImportacion";
import { catalogoRepository } from "./catalogoRepository";

const moneda = "$#,##0.00";
const columnas = {
  codigo: { header: CAMPOS_CATALOGO.codigo, key: "codigo", numFmt: "@", width: 22 },
  nombre: { header: CAMPOS_CATALOGO.nombre, key: "nombre", width: 38 },
  codigoProveedor: { header: CAMPOS_CATALOGO.codigoProveedor, key: "codigoProveedor", numFmt: "@", width: 26 },
  marca: { header: CAMPOS_CATALOGO.marca, key: "marca" },
  modelo: { header: CAMPOS_CATALOGO.modelo, key: "modelo" },
  descripcion: { header: CAMPOS_CATALOGO.descripcion, key: "descripcion", width: 40 },
  categorias: { header: CAMPOS_CATALOGO.categorias, key: "categorias", width: 32 },
  compra: { header: CAMPOS_CATALOGO.compra, key: "compra", numFmt: moneda },
  venta: { header: CAMPOS_CATALOGO.venta, key: "venta", numFmt: moneda },
} satisfies Record<CampoCatalogo, ExcelColumnDef>;

function normalizarFila(fila: FilaCatalogo, proveedor: boolean, cotizacionVenta?: number) {
  const normalizada: Record<string, string | number | string[]> = { s: fila.s, r: fila.r };
  for (const campo of camposCatalogo(proveedor)) {
    const dato = fila[campo];
    if (dato === undefined || String(dato).trim() === "") continue;
    if (campo === "compra" || campo === "venta") {
      const importe = parsearMontoCatalogo(dato);
      const importeEnPesos = campo === "venta" && cotizacionVenta !== undefined
        ? Math.round(importe * cotizacionVenta * 100) / 100
        : importe;
      if (!Number.isFinite(importeEnPesos) || importe < 0) {
        normalizada.error = `${CAMPOS_CATALOGO[campo]} debe ser un número no negativo.`;
      } else {
        normalizada[campo] = importeEnPesos;
      }
    } else if (campo === "categorias") {
      const categorias = leerCategorias(String(dato));
      if (categorias.length) normalizada.categorias = categorias;
      else normalizada.error = "Ingresá nombres válidos de categorías separados por punto y coma.";
    } else {
      const texto = String(dato).trim();
      normalizada[campo] = campo === "codigo" ? texto.toUpperCase() : texto;
    }
  }
  return normalizada;
}

export function createCatalogoService(repo = catalogoRepository) {
  return {
    async exportar(supabase: SupabaseClient, proveedorId: string | null) {
      if (proveedorId) {
        const { data, error } = await repo.proveedor(supabase, proveedorId);
        if (error || !data) return { data: null, error };
        return { data: buildMultiSheetWorkbook({ sheets: [{
          name: "Productos del proveedor",
          columns: [columnas.codigo, columnas.nombre, columnas.codigoProveedor, columnas.compra],
          rows: data.map((fila) => ({ ...fila.producto, codigoProveedor: fila.codigo_proveedor, compra: Number(fila.costo_referencia) })),
        }] }), error: null };
      }
      const { data, error } = await repo.general(supabase);
      if (error || !data) return { data: null, error };
      return { data: buildMultiSheetWorkbook({ sheets: [{
        name: "Catálogo general", columns: camposCatalogo(false).map((campo) => columnas[campo]),
        rows: data.map((fila) => ({
          ...fila, categorias: codificarCategorias(fila.categorias), compra: Number(fila.costo_unitario), venta: Number(fila.precio_unitario),
        })),
      }] }), error: null };
    },
    importar(supabase: SupabaseClient, lote: LoteCatalogo, confirmacion?: { clave: string; revisiones: Record<string, string> }) {
      const hayCosto = lote.filas.some((fila) => fila.compra !== undefined && String(fila.compra).trim() !== "");
      const monedaCosto = hayCosto ? lote.moneda : "ARS";
      return repo.importar<RevisionCatalogo | ResultadoCatalogo>(supabase, {
        p_proveedor: lote.proveedorId, p_filas: lote.filas.map((fila) => normalizarFila(fila, lote.proveedorId !== null, lote.cotizacionVenta)),
        p_moneda: monedaCosto, p_cotizacion: monedaCosto === "USD" ? lote.cotizacion ?? null : null,
        p_clave: confirmacion?.clave ?? null, p_revisiones: confirmacion?.revisiones ?? null,
      });
    },
    copiar(supabase: SupabaseClient, proveedorId: string, clave: string, items: { id: string; actual: number }[] | null) {
      return repo.copiar<CostoCopiable[] | { actualizados: number }>(supabase, proveedorId, clave, items);
    },
    async cotizacion() {
      const response = await fetch("https://dolarapi.com/v1/dolares/blue", {
        cache: "no-store", signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error("DolarApi no disponible");
      const { venta, fechaActualizacion } = await response.json();
      if (typeof venta !== "number" || !Number.isFinite(venta) || venta <= 0) throw new Error("Cotización inválida");
      const fecha = typeof fechaActualizacion === "string" && Number.isFinite(Date.parse(fechaActualizacion)) ? fechaActualizacion : null;
      return { venta, fecha };
    },
  };
}

export const catalogoService = createCatalogoService();
