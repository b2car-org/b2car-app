import type { SupabaseClient } from "@supabase/supabase-js";
import type { Cliente } from "@/model/types";
import { TipoCliente } from "@/model/types";
import {
  normalizePaginationLimit,
  sliceWithHasMore,
} from "@/lib/pagination";

export type ClienteListRow = {
  id: string;
  tipo_cliente: TipoCliente;
  fecha_creacion?: string | null;
  particular?: {
    nombre?: string;
    apellido?: string;
    codigo_pais?: string;
    telefono?: string;
    email?: string;
    direccion?: string;
    dni_cuil?: string | null;
  } | null;
  empresa?: {
    nombre?: string;
    codigo_pais?: string;
    telefono?: string;
    email?: string;
    direccion?: string;
    cuit?: string;
  } | null;
};

export type ClienteListRpcRow = {
  id: string;
  tipo_cliente: TipoCliente;
  fecha_creacion?: string | null;
  nombre?: string | null;
  apellido?: string | null;
  codigo_pais?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  dni_cuil?: string | null;
  cuit?: string | null;
  saldo_cuenta?: number | string | null;
  vehiculos_count?: number | string | null;
};

export type ClienteListFilters = {
  limit?: number;
  search?: string;
  tipo?: "particular" | "empresa";
  saldo?: "PENDIENTE" | "AL_DIA" | "A_FAVOR";
};

export type ClienteListPageResult = {
  rows: Cliente[];
  hasMore: boolean;
};

function mapClienteListRow(row: ClienteListRpcRow): Cliente {
  const saldo_cuenta = Number(row.saldo_cuenta ?? 0);
  const vehiculos_count = Number(row.vehiculos_count ?? 0);

  if (row.tipo_cliente === TipoCliente.PARTICULAR) {
    const nombre = `${row.nombre || ""} ${row.apellido || ""}`.trim();
    return {
      id: row.id,
      nombre,
      tipo_cliente: row.tipo_cliente,
      codigo_pais: row.codigo_pais ?? "",
      telefono: row.telefono ?? "",
      email: row.email ?? "",
      direccion: row.direccion ?? "",
      dni_cuil: row.dni_cuil ?? null,
      saldo_cuenta,
      vehiculos_count,
    };
  }

  return {
    id: row.id,
    nombre: row.nombre ?? "",
    tipo_cliente: row.tipo_cliente,
    codigo_pais: row.codigo_pais ?? "",
    telefono: row.telefono ?? "",
    email: row.email ?? "",
    direccion: row.direccion ?? "",
    cuit: row.cuit ?? undefined,
    saldo_cuenta,
    vehiculos_count,
  };
}

export const clienteService = {
  async countAll(supabase: SupabaseClient): Promise<number> {
    const { data, error } = await supabase.rpc("dashboard_count_clientes");
    if (error) throw new Error(error.message);
    return (data ?? 0) as number;
  },

  async nuevosPorDia(
    supabase: SupabaseClient,
    fromISO: string,
    toISO: string
  ): Promise<{ dias: string[]; valor: number[] }> {
    const { data, error } = await supabase.rpc("dashboard_clientes_nuevos_por_dia", {
      p_from: fromISO,
      p_to: toISO,
    });
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as Array<{ label?: unknown; valor?: unknown }>;
    const dias: string[] = [];
    const valor: number[] = [];
    for (const r of rows) {
      dias.push(String(r.label ?? ""));
      valor.push(Number(r.valor ?? 0) || 0);
    }

    return { dias, valor };
  },

  async getClientes(
    supabase: SupabaseClient,
    filters?: ClienteListFilters
  ): Promise<{ data: ClienteListPageResult | null; error: Error | null }> {
    const limit = normalizePaginationLimit(filters?.limit);
    const safeSearch = String(filters?.search ?? "").trim();
    const safeTipo = filters?.tipo ?? null;
    const safeSaldo = filters?.saldo ?? null;

    const { data, error } = await supabase.rpc("rpc_clientes_listar", {
      p_search: safeSearch || null,
      p_tipo: safeTipo,
      p_saldo: safeSaldo,
      p_limit: limit,
    });

    if (error) {
      return { data: null, error: new Error(error.message) };
    }

    const rows = (data ?? []) as ClienteListRpcRow[];
    const { items, hasMore } = sliceWithHasMore(rows, limit);

    return {
      data: {
        rows: items.map(mapClienteListRow),
        hasMore,
      },
      error: null,
    };
  },
};
