import type {
  GetStockByIdResponse,
  GetStocksResponse,
  UpdateStockRequest,
  UpdateStockResponse,
  UpsertStockRequest,
  UpsertStockResponse,
} from "@/app/api/stocks/contracts";
import { logger } from "@/lib/logger";

export type GetStocksInput = {
  tallerId?: string;
  search?: string;
  proveedorId?: string;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
};

type UpsertStockClientResponse = UpsertStockResponse & {
  status?: number;
};

export const stocksClient = {
  async getAll(params?: GetStocksInput): Promise<GetStocksResponse> {
    try {
      const sp = new URLSearchParams();
      if (params?.tallerId?.trim()) sp.set("tallerId", params.tallerId.trim());
      if (params?.search?.trim()) sp.set("search", params.search.trim());
      if (params?.proveedorId?.trim()) sp.set("proveedorId", params.proveedorId.trim());
      if (typeof params?.page === "number") sp.set("page", String(params.page));
      if (typeof params?.pageSize === "number") sp.set("pageSize", String(params.pageSize));
      const qs = sp.toString();
      const res = await fetch(`/api/stocks${qs ? `?${qs}` : ""}`, {
        ...(params?.signal ? { signal: params.signal } : {}),
      });
      const body: GetStocksResponse = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return { data: body.data || [], pagination: body.pagination, error: null };
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        throw err;
      }
      const message = err instanceof Error ? err.message : "Error cargando stocks";
      return { data: null, error: message };
    }
  },

  async getById(id: string): Promise<GetStockByIdResponse> {
    try {
      const res = await fetch(`/api/stocks/${id}`);
      const body: GetStockByIdResponse = await res.json();
      if (!res.ok) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return { data: body.data || null, error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error cargando stock";
      return { data: null, error: message };
    }
  },

  async upsert(input: UpsertStockRequest): Promise<UpsertStockClientResponse> {
    try {
      const res = await fetch("/api/stocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      logger.debug("Upsert stock fetch response:", res);
      const body: UpsertStockResponse = await res.json().catch(() => ({ data: null, error: `Error ${res.status}` }));
      if (!res.ok  || body?.error) {
        return { data: null, error: body?.error || `Error ${res.status}`, status: res.status };
      }
      return { data: body.data || null, error: null, status: res.status };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "No se pudo guardar el stock";
      return { data: null, error: message };
    }
  },

  async update(id: string, input: UpdateStockRequest): Promise<UpdateStockResponse> {
    try {
      const res = await fetch(`/api/stocks/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body: UpdateStockResponse = await res.json().catch(() => ({ data: null, error: `Error ${res.status}` }));
      if (!res.ok || body?.error) {
        return { data: null, error: body?.error || `Error ${res.status}` };
      }
      return { data: body.data || null, error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "No se pudo actualizar el stock";
      return { data: null, error: message };
    }
  },

  async delete(id: string): Promise<{ error?: string | null }> {
    try {
      const res = await fetch(`/api/stocks/${id}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.error) {
        return { error: body?.error || `Error ${res.status}` };
      }
      return { error: null };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "No se pudo eliminar el stock";
      return { error: message };
    }
  },
};

