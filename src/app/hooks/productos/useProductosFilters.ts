"use client";

import { useState } from "react";
import type { Producto } from "@/app/providers/ProductosProvider";
import { getStockStatus, type StockStatus } from "@/lib/stock";

export type ProductosFilters = {
  categorias: string[];
  estado: StockStatus | "";
  visibilidad: "inventario" | "esporadico" | "todos";
};

function createEmptyFilters(): ProductosFilters {
  return { categorias: [], estado: "", visibilidad: "inventario" };
}

function getRelevantStocks(producto: Producto, tallerId: string) {
  const stocks = producto.stocks ?? [];
  return tallerId ? stocks.filter((stock) => stock.tallerId === tallerId) : stocks;
}

function statusRank(status: StockStatus) {
  if (status === "critico") return 0;
  if (status === "bajo") return 1;
  if (status === "alto") return 2;
  return 3;
}

export function getProductoStockSummary(producto: Producto, tallerId = "") {
  const stocks = getRelevantStocks(producto, tallerId);
  const stockTotal = stocks.reduce((total, stock) => total + (Number(stock.stockActual) || 0), 0);
  const statuses = stocks.map((stock) => getStockStatus(stock));
  const worstStatus = statuses.sort((a, b) => statusRank(a) - statusRank(b))[0] ?? null;

  return {
    stockTotal,
    talleresConStock: stocks.length,
    worstStatus,
  };
}

export function useProductosFilters() {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<ProductosFilters>(createEmptyFilters);

  const applyFilters = (next: ProductosFilters) => setFilters(next);

  return {
    search,
    setSearch,
    filters,
    applyFilters,
  };
}
