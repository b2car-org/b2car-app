import type { StockStatus } from "@/lib/stock";

export type StockVisibilidad = "taller" | "esporadico" | "todos";

export type StockFilters = {
  categorias: string[];
  estado: StockStatus | "";
  visibilidad: StockVisibilidad;
};

export type StockChipKind =
  | { type: "estado" }
  | { type: "categoria"; value: string }
  | { type: "visibilidad" };

export type StockChip = { key: string; text: string; kind: StockChipKind };

