export type StockMovementType = "entrada" | "salida";

export type StockMovement = {
  fecha: string;
  tipo: StockMovementType;
  cantidad: number;
  motivo: string;
};

export type StockProveedorCatalogo = {
  proveedorId: string;
  codigoProveedor: string | null;
  costoReferencia: number;
};

export type StockItem = {
  id: string;
  productoId: string;
  tallerId: string;
  nombre: string;
  codigo: string;
  categorias: string[];
  stockActual: number;
  stockDisponible?: number;
  stockReservado?: number;
  stockPendiente?: number;
  stockMinimo: number;
  stockMaximo: number;
  ubicacion?: string | null;
  costoUnitario: number;
  precioUnitario: number;
  ivaAlicuotaId?: number | null;
  showInStock: boolean;
  ultimaActualizacion: string;
  historialMovimientos: StockMovement[];
  proveedorCatalogo?: StockProveedorCatalogo | null;
};

