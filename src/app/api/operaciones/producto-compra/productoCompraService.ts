import type { SupabaseClient } from "@supabase/supabase-js";
import { isValidUuid } from "@/lib/uuid";
import { isValidStockLevels } from "@/lib/stock";
import type { PrepararProductoCompraInput } from "./contracts";
import { productoCompraRepository } from "./productoCompraRepository";

export function parsePrepararProductoCompra(body: unknown): PrepararProductoCompraInput | null {
  if (!body || typeof body !== "object") return null;
  const {
    modo, tallerId, proveedorId = null, productoId, nombre, codigo, codigoProveedor,
    stockMinimo = 0, stockMaximo = 0, costoUnitario = 0, precioUnitario = 0, categorias = [],
  } = body as Record<string, unknown>;
  if (!isValidUuid(tallerId) || !isValidUuid(productoId)) return null;
  if (proveedorId !== null && !isValidUuid(proveedorId)) return null;
  if (codigoProveedor !== undefined && typeof codigoProveedor !== "string") return null;
  if (!esNivelStock(stockMinimo) || !esNivelStock(stockMaximo)) return null;
  if (!isValidStockLevels({ stockActual: 0, stockMinimo, stockMaximo })) return null;

  const base = {
    tallerId, proveedorId, productoId,
    codigoProveedor: proveedorId ? codigoProveedor?.trim() : undefined,
    stockMinimo, stockMaximo,
  };
  if (modo === "vincular") return { ...base, modo };
  if (modo !== "crear" || typeof nombre !== "string" || typeof codigo !== "string") return null;
  if (!nombre.trim() || !codigo.trim()) return null;
  if (!esPrecio(costoUnitario) || !esPrecio(precioUnitario)) return null;
  if (!Array.isArray(categorias) || !categorias.every((categoria) => typeof categoria === "string")) return null;

  return {
    ...base,
    modo,
    nombre: nombre.trim(),
    codigo: codigo.trim().toUpperCase(),
    costoUnitario,
    precioUnitario,
    categorias: [...new Set(categorias.map((categoria: string) => categoria.trim()).filter(Boolean))],
  };
}

function esNivelStock(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2_147_483_647;
}

function esPrecio(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function createProductoCompraService(repo = productoCompraRepository) {
  return {
    buscar: (supabase: SupabaseClient, term: string) => repo.buscar(supabase, term),
    preparar: (supabase: SupabaseClient, input: PrepararProductoCompraInput) => repo.preparar(supabase, input),
  };
}

export const productoCompraService = createProductoCompraService();
