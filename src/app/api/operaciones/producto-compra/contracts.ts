export type ProductoCatalogoCompra = {
  id: string;
  nombre: string;
  codigo: string;
};

export type SeleccionProductoCompra = {
  productoId: string;
  codigoProveedor?: string;
  stockMinimo?: number;
  stockMaximo?: number;
} & (
  | {
    modo: "crear";
    nombre: string;
    codigo: string;
    costoUnitario?: number;
    precioUnitario?: number;
    categorias?: string[];
  }
  | { modo: "vincular" }
);

export type PrepararProductoCompraInput = SeleccionProductoCompra & {
  tallerId: string;
  proveedorId: string | null;
};

export type ProductoCompraPreparado = {
  productoId: string;
  stockId: string;
  nombre: string;
  codigo: string;
  codigoProveedor: string | null;
  costoReferencia: number | null;
  costoUnitario: number;
  precioUnitario: number;
  ivaAlicuotaId: number;
  stockActual: number;
  stockReservado: number;
  stockPendiente: number;
};

export type ProductoCompraResponse<T> = {
  data: T | null;
  error: string | null;
  code?: "CODIGO_DUPLICADO";
};
