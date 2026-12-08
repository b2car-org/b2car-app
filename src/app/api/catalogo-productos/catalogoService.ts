import type { SupabaseClient } from "@supabase/supabase-js";
import { buildMultiSheetWorkbook, type ExcelColumnDef } from "@/lib/excel/excelExportBuilder";
import {
  CAMPOS_CATALOGO, camposCatalogo, codificarCategorias, leerCategorias, parsearMontoCatalogo, parsearStockCatalogo,
  type CampoCatalogo, type FilaCatalogo, type LoteCatalogo, type RevisionCatalogo, type ResultadoCatalogo, type CostoCopiable,
  type StockAltasCatalogo,
} from "@/lib/excel/catalogoImportacion";
import { createHash } from "node:crypto";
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
  stock: { header: CAMPOS_CATALOGO.stock, key: "stock" },
  ubicacion: { header: CAMPOS_CATALOGO.ubicacion, key: "ubicacion" },
} satisfies Record<CampoCatalogo, ExcelColumnDef>;

// Clave determinista por lote, sucursal y producto: reintentar la confirmación no duplica el stock inicial.
function claveStock(clave: string, tallerId: string, codigo: string) {
  const bytes = createHash("sha256").update(`${clave}|${tallerId}|${codigo}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function normalizarFila(fila: FilaCatalogo, proveedor: boolean, cotizacionVenta?: number) {
  const normalizada: Record<string, string | number | string[]> = { s: fila.s, r: fila.r };
  for (const campo of camposCatalogo(proveedor)) {
    const dato = fila[campo];
    if (dato === undefined || String(dato).trim() === "") continue;
    if (campo === "stock") {
      // El stock no viaja a la importación SQL: se aplica después a los productos nuevos.
      if (Number.isNaN(parsearStockCatalogo(dato))) normalizada.error = `${CAMPOS_CATALOGO.stock} debe ser un número entero no negativo.`;
    } else if (campo === "compra" || campo === "venta") {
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
        name: "Catálogo general", columns: camposCatalogo(false).filter((campo) => campo !== "stock" && campo !== "ubicacion").map((campo) => columnas[campo]),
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
        ...(lote.tallerUbicacionId ? { p_taller_ubicacion: lote.tallerUbicacionId } : {}),
      });
    },
    async configurarStock(
      supabase: SupabaseClient, lote: LoteCatalogo, clave: string, { altas, tallerIds }: StockAltasCatalogo,
    ): Promise<{ configurados: number; fallidos: number }> {
      const codigos = [...new Set(altas.map((codigo) => codigo.trim().toUpperCase()).filter(Boolean))];
      const cantidades = new Map<string, number>();
      for (const fila of lote.filas) {
        const codigo = typeof fila.codigo === "string" || typeof fila.codigo === "number" ? String(fila.codigo).trim().toUpperCase() : "";
        if (!codigo || cantidades.has(codigo) || fila.stock === undefined) continue;
        const cantidad = parsearStockCatalogo(fila.stock);
        if (!Number.isNaN(cantidad)) cantidades.set(codigo, cantidad);
      }
      const productos = await repo.productosPorCodigo(supabase, codigos);
      let configurados = 0;
      let fallidos = tallerIds.length * (codigos.length - productos.length);
      const tareas = productos.flatMap((producto) => tallerIds.map((tallerId) => ({
        tallerId, productoId: producto.id, cantidad: cantidades.get(producto.codigo) ?? 0,
        clave: claveStock(clave, tallerId, producto.codigo),
      })));
      for (let i = 0; i < tareas.length; i += 20) {
        const resultados = await Promise.all(tareas.slice(i, i + 20).map((tarea) => repo.crearStock(supabase, tarea)));
        for (const error of resultados) {
          // 23505: la confirmación se reintentó y el stock inicial ya estaba cargado.
          if (!error || error.code === "23505") configurados++;
          else fallidos++;
        }
      }
      return { configurados, fallidos };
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
