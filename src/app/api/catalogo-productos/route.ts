import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/supabase/server";
import { buildExcelResponse } from "@/lib/excel/excelExportBuilder";
import {
  camposCatalogo, MAX_CATALOGO_FILAS, MAX_CATALOGO_REQUEST, MAX_TALLERES_STOCK, type LoteCatalogo, type StockAltasCatalogo,
} from "@/lib/excel/catalogoImportacion";
import { logger } from "@/lib/logger";
import { Permission } from "@/lib/permissions";
import { requirePermission } from "@/lib/requirePermission";
import { isValidUuid } from "@/lib/uuid";
import { ServiceError, toServiceError } from "@/app/api/serviceError";
import { catalogoService } from "./catalogoService";

export const runtime = "nodejs";

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status });
}

function errorCatalogo(error: PostgrestError | null, lote?: LoteCatalogo) {
  const tipo = error && toServiceError(error);
  if (tipo === ServiceError.NotFound) return errorResponse("No se encontró el proveedor o la importación seleccionada.", 404);
  if (tipo === ServiceError.Validation) return errorResponse(error!.message, 400);
  if (error?.code === "42501") return errorResponse(error.message, 403);
  if (error?.code === "40001" || error?.code === "40P01" || tipo === ServiceError.Conflict) {
    const indice = error?.details && /^\d+$/.test(error.details) ? Number(error.details) : -1;
    const fila = lote?.filas[indice];
    const ubicacion = fila ? `Hoja «${lote?.hojas[fila.s]}», fila ${fila.r}. ` : "";
    const mensaje = error?.code === "40001" || error?.message.startsWith("La clave de confirmación")
      ? error.message : "Otro cambio afectó el lote. Volvé a revisar los datos antes de confirmar.";
    return errorResponse(ubicacion + mensaje, 409);
  }
  logger.error("Error en la importación de catálogo", { code: error?.code });
  return errorResponse("No se pudo completar la operación del catálogo.", 500);
}

function esObjeto(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function esLote(value: Record<string, unknown>, proveedorId: string | null): value is Record<string, unknown> & LoteCatalogo {
  if (value.moneda !== "ARS" && value.moneda !== "USD") return false;
  if (value.cotizacion !== undefined && (typeof value.cotizacion !== "number" || !Number.isFinite(value.cotizacion))) return false;
  if (value.cotizacionVenta !== undefined && (typeof value.cotizacionVenta !== "number" || !Number.isFinite(value.cotizacionVenta) || value.cotizacionVenta <= 0)) return false;
  if (value.tallerUbicacionId !== undefined && !isValidUuid(value.tallerUbicacionId)) return false;
  if (!Array.isArray(value.hojas) || !value.hojas.length || !value.hojas.every((nombre) => typeof nombre === "string" && nombre.length > 0 && nombre.length <= 31)) return false;
  if (!Array.isArray(value.filas) || !value.filas.length || value.filas.length > MAX_CATALOGO_FILAS) return false;
  const campos = new Set<string>(camposCatalogo(proveedorId !== null));
  const totalHojas = value.hojas.length;
  return value.filas.every((fila) => esObjeto(fila) && typeof fila.r === "number" && Number.isInteger(fila.r) && fila.r >= 2 && fila.r <= 1_048_576
    && typeof fila.s === "number" && Number.isInteger(fila.s) && fila.s >= 0 && fila.s < totalHojas
    && Object.entries(fila).every(([campo, dato]) => campo === "s" || campo === "r" || (campos.has(campo)
      && ((typeof dato === "string" && !dato.includes("\0")) || (typeof dato === "number" && Number.isFinite(dato))))));
}

function leerStockAltas(body: Record<string, unknown>): StockAltasCatalogo | null {
  const { altas, tallerIds } = body;
  if (!Array.isArray(altas) || !Array.isArray(tallerIds) || !altas.length || !tallerIds.length) return null;
  if (altas.length > MAX_CATALOGO_FILAS || tallerIds.length > MAX_TALLERES_STOCK) return null;
  if (!altas.every((codigo) => typeof codigo === "string" && codigo.length <= 200) || !tallerIds.every((id) => isValidUuid(id))) return null;
  return { altas: altas as string[], tallerIds: [...new Set(tallerIds as string[])] };
}

async function leerRequest(req: Request): Promise<unknown> {
  const lector = req.body?.getReader();
  if (!lector) throw new SyntaxError();
  const decoder = new TextDecoder();
  const partes: string[] = [];
  let bytes = 0;
  for (;;) {
    const { value, done } = await lector.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_CATALOGO_REQUEST) {
      await lector.cancel();
      throw new RangeError();
    }
    partes.push(decoder.decode(value, { stream: true }));
  }
  partes.push(decoder.decode());
  return JSON.parse(partes.join(""));
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const proveedorId = params.get("proveedorId");
  if (proveedorId !== null && !isValidUuid(proveedorId)) return errorResponse("Proveedor inválido.", 400);
  const supabase = await createClient();
  const authError = await requirePermission(proveedorId ? Permission.ProveedoresView : Permission.ProductosView, supabase);
  if (authError) return authError;

  if (params.has("cotizacion")) {
    try {
      return Response.json({ data: await catalogoService.cotizacion() });
    } catch {
      return errorResponse("No se pudo obtener la cotización de DolarApi. Podés ingresarla manualmente.", 502);
    }
  }

  try {
    const { data, error } = await catalogoService.exportar(supabase, proveedorId);
    if (error || !data) return errorCatalogo(error);
    return await buildExcelResponse(data, proveedorId ? "productos_proveedor.xlsx" : "catalogo_general.xlsx");
  } catch {
    return errorCatalogo(null);
  }
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    if (Number(req.headers.get("content-length")) > MAX_CATALOGO_REQUEST) throw new RangeError();
    body = await leerRequest(req);
  } catch (error) {
    return error instanceof RangeError ? errorResponse("El lote supera el límite de 4 MB de datos.", 413) : errorResponse("Lote inválido.", 400);
  }
  if (!esObjeto(body) || (body.proveedorId !== null && !isValidUuid(body.proveedorId))) return errorResponse("Catálogo inválido.", 400);

  const proveedorId = body.proveedorId;
  const supabase = await createClient();
  const authError = await requirePermission(proveedorId ? Permission.ProveedoresView : Permission.ProductosView, supabase);
  if (authError) return authError;

  if (body.accion === "copiar" || body.accion === "costos") {
    if (!proveedorId || !isValidUuid(body.clave)) return errorResponse("Importación inválida.", 400);
    const items = body.accion === "costos" ? null : body.items;
    if (body.accion === "copiar" && (!Array.isArray(items) || items.length < 1 || items.length > MAX_CATALOGO_FILAS
      || !items.every((item) => esObjeto(item) && isValidUuid(item.id) && typeof item.actual === "number" && Number.isFinite(item.actual)))) {
      return errorResponse("Selección de costos inválida.", 400);
    }
    const { data, error } = await catalogoService.copiar(supabase, proveedorId, body.clave, items as { id: string; actual: number }[] | null);
    return error ? errorCatalogo(error) : Response.json({ data });
  }

  if (body.accion !== "revisar" && body.accion !== "confirmar") return errorResponse("Acción inválida.", 400);
  if (Array.isArray(body.filas) && body.filas.length > MAX_CATALOGO_FILAS) return errorResponse("El lote supera el límite de 12.000 filas.", 413);
  if (!esLote(body, proveedorId)) return errorResponse("Los datos del lote son inválidos.", 400);
  let confirmacion: { clave: string; revisiones: Record<string, string> } | undefined;
  if (body.accion === "confirmar") {
    const { clave, revisiones } = body;
    if (!isValidUuid(clave) || !esObjeto(revisiones) || !Object.entries(revisiones).every(([indice, huella]) => /^\d{1,5}$/.test(indice)
      && Number(indice) < body.filas.length && typeof huella === "string" && /^[a-f0-9]{64}$/.test(huella))) {
      return errorResponse("Faltan los datos revisados del lote.", 400);
    }
    confirmacion = { clave, revisiones: revisiones as Record<string, string> };
  }
  const { data, error } = await catalogoService.importar(supabase, body, confirmacion);
  if (error) return errorCatalogo(error, body);
  const stock = leerStockAltas(body);
  if (confirmacion && stock && esObjeto(data)) {
    try {
      return Response.json({ data: { ...data, stock: await catalogoService.configurarStock(supabase, body, confirmacion.clave, stock) } });
    } catch {
      return Response.json({ data: { ...data, stock: { configurados: 0, fallidos: stock.altas.length * stock.tallerIds.length } } });
    }
  }
  return Response.json({ data });
}
