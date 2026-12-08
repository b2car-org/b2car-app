import type { ProductoDTO, StockDTO, StockItemDTO } from "@/model/dtos";
import type { PaginationMeta } from "@/lib/pagination";

export type GetStocksResponse = {
  data: StockItemDTO[] | null;
  pagination?: PaginationMeta;
  error?: string | null;
};

export type UpsertStockRequest = {
  tallerId: string;
  productoId: string;
  cantidad?: number;
  stock_minimo?: number;
  stock_maximo?: number;
  ubicacion?: string | null;
};

export type UpsertStockResponse = {
  data: StockDTO | null;
  error?: string | null;
};

export type GetStockByIdResponse = {
  data: (StockDTO & { producto: ProductoDTO | null }) | null;
  error?: string | null;
};

export type UpdateStockRequest = Partial<{
  cantidad: number;
  stock_minimo: number;
  stock_maximo: number;
  ubicacion: string | null;
}>;

export type UpdateStockResponse = {
  data: StockDTO | null;
  error?: string | null;
};

