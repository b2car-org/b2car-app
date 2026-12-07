import { MAX_CATALOGO_REQUEST } from "@/lib/excel/catalogoImportacion";

export class ErrorCatalogo extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export function urlCatalogo(proveedorId: string | null, cotizacion = false) {
  const params = new URLSearchParams();
  if (proveedorId) params.set("proveedorId", proveedorId);
  if (cotizacion) params.set("cotizacion", "1");
  return `/api/catalogo-productos${params.size ? `?${params}` : ""}`;
}

async function leerRespuesta<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.data == null) {
    throw new ErrorCatalogo(payload?.error ?? "No se pudo completar la operación del catálogo.", response.status);
  }
  return payload.data as T;
}

export const catalogoProductosClient = {
  async enviar<T>(payload: object): Promise<T> {
    const body = JSON.stringify(payload);
    if (new TextEncoder().encode(body).byteLength > MAX_CATALOGO_REQUEST) {
      throw new ErrorCatalogo("El lote supera el límite de 4 MB de datos. Seleccioná una hoja o prepará un archivo más chico.", 413);
    }
    return leerRespuesta<T>(await fetch(urlCatalogo(null), {
      method: "POST", headers: { "Content-Type": "application/json" }, body,
    }));
  },
  async cotizacion(proveedorId: string | null, signal: AbortSignal) {
    return leerRespuesta<{ venta: number; fecha: string | null }>(await fetch(urlCatalogo(proveedorId, true), { signal }));
  },
};
