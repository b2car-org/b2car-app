import type { ProductoDTO, ProductoDetailDTO } from "@/model/dtos";
import type { PaginationMeta } from "@/lib/pagination";

export type ProductosStats = {
  total: number;
  criticos: number;
  bajos: number;
  altos: number;
  normales: number;
};

export type GetProductosResponse = {
  data: ProductoDTO[] | null;
  pagination?: PaginationMeta;
  stats?: ProductosStats;
  error?: string | null;
};

export type CreateProductoRequest = {
  codigo: string;
  nombre: string;
  marca?: string;
  modelo?: string;
  descripcion?: string;
  precio_unitario: number;
  costo_unitario: number;
  categorias?: string[];
  show_in_stock?: boolean;
};

export type CreateProductoResponse = {
  data: ProductoDTO | null;
  error?: string | null;
};

export type GetProductoByIdResponse = {
  data: ProductoDetailDTO | null;
  error?: string | null;
};

export type UpdateProductoRequest = Partial<{
  codigo: string;
  nombre: string;
  marca: string | null;
  modelo: string | null;
  descripcion: string | null;
  precio_unitario: number;
  costo_unitario: number;
  categorias: string[];
  show_in_stock: boolean;
}>;

export type UpdateProductoResponse = {
  data: ProductoDetailDTO | null;
  error?: string | null;
};

