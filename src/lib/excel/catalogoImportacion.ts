export const MAX_CATALOGO_FILAS = 12_000;
export const MAX_CATALOGO_ARCHIVO = 8 * 1024 * 1024;
export const MAX_CATALOGO_REQUEST = 4_000_000;

export const CAMPOS_CATALOGO = {
  codigo: "Código",
  nombre: "Nombre",
  codigoProveedor: "Código del Proveedor",
  marca: "Marca",
  modelo: "Modelo",
  descripcion: "Descripción",
  categorias: "Categorías",
  compra: "Precio Compra",
  venta: "Precio Venta",
  stock: "Stock físico",
  ubicacion: "Ubicación",
} as const;

export type CampoCatalogo = keyof typeof CAMPOS_CATALOGO;
export type MapeoCatalogo = Partial<Record<CampoCatalogo, number>>;
export type ValorCatalogo = string | number;
export type FilaCatalogo = Partial<Record<CampoCatalogo, ValorCatalogo>> & {
  s: number;
  r: number;
};

export type LoteCatalogo = {
  proveedorId: string | null;
  hojas: string[];
  filas: FilaCatalogo[];
  moneda: "ARS" | "USD";
  cotizacion?: number;
  // Si está presente, la columna de venta está expresada en USD.
  cotizacionVenta?: number;
  tallerUbicacionId?: string;
};

export const MAX_TALLERES_STOCK = 50;

/** Productos nuevos (códigos) y sucursales donde se les configura stock al confirmar la carga. */
export type StockAltasCatalogo = { altas: string[]; tallerIds: string[] };

export type RevisionFila = {
  indices: number[];
  codigo?: string;
  alta?: boolean;
  vinculo?: boolean;
  campos?: CampoCatalogo[];
  compra?: [number, number];
  venta?: [number, number];
  error?: string;
  revision?: string;
};

export type RevisionCatalogo = {
  filas: RevisionFila[];
  puedeCopiar: boolean;
};

export type CostoCopiable = { id: string; codigo: string; actual: number; nuevo: number };
export type ResultadoCatalogo = {
  altas: number;
  cambios: number;
  vinculos: number;
  sinCambios: number;
  ventaCero: string[];
  costos: CostoCopiable[];
  stock?: { configurados: number; fallidos: number };
  ubicacion?: { actualizados: number; fallidos: number };
};

export function camposCatalogo(proveedor: boolean): readonly CampoCatalogo[] {
  return proveedor
    ? ["codigo", "codigoProveedor", "nombre", "compra", "venta", "stock", "ubicacion"]
    : ["codigo", "nombre", "marca", "modelo", "descripcion", "categorias", "compra", "venta", "stock", "ubicacion"];
}

/** Cantidad entera no negativa del stock físico, o NaN si el valor no es válido. */
export function parsearStockCatalogo(valor: ValorCatalogo): number {
  const cantidad = parsearMontoCatalogo(valor);
  return Number.isInteger(cantidad) && cantidad >= 0 && cantidad <= 2_000_000_000 ? cantidad : NaN;
}

export function parsearMontoCatalogo(valor: ValorCatalogo): number {
  if (typeof valor === "number") return valor;
  const limpio = valor.trim().replace(/^(?:ARS|USD|\$)\s*/i, "");
  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(limpio)) {
    return Number(limpio.replaceAll(".", "").replace(",", "."));
  }
  if (/^-?\d+(?:[.,]\d+)?$/.test(limpio)) return Number(limpio.replace(",", "."));
  return NaN;
}

export function codificarCategorias(categorias: string[]): string {
  return categorias.map((nombre) => nombre.replaceAll("\\", "\\\\").replaceAll(";", "\\;")).join("; ");
}

export function leerCategorias(valor: string): string[] {
  const categorias = valor.match(/(?:\\[\\;]|[^;])+/g) ?? [];
  return [...new Set(categorias.map((nombre) => nombre.replace(/\\([\\;])/g, "$1").trim()).filter(Boolean))];
}
