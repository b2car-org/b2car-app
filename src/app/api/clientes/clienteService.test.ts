import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clienteService } from "./clienteService";
import { TipoCliente } from "@/model/types";

function createRpcFake(
  resolveRpc: (
    fn: string,
    params: unknown
  ) => Promise<{ data: unknown; error: { message: string } | null }> | { data: unknown; error: { message: string } | null }
): SupabaseClient {
  return {
    rpc: (fn: string, params: unknown) => Promise.resolve(resolveRpc(fn, params)),
  } as unknown as SupabaseClient;
}

describe("clienteService.getClientes", () => {
  it("invoca rpc_clientes_listar con parámetros por defecto y mapea particulares y empresas", async () => {
    let calledFn = "";
    let calledParams: unknown = null;

    const supabase = createRpcFake((fn, params) => {
      calledFn = fn;
      calledParams = params;
      return {
        data: [
          {
            id: "c-1",
            tipo_cliente: TipoCliente.PARTICULAR,
            nombre: "Juan",
            apellido: "Pérez",
            codigo_pais: "+54",
            telefono: "1122334455",
            email: "juan@test.com",
            direccion: "Calle 123",
            dni_cuil: "30111222",
            cuit: null,
            saldo_cuenta: "1500.5",
            vehiculos_count: "2",
          },
          {
            id: "c-2",
            tipo_cliente: TipoCliente.EMPRESA,
            nombre: "ACME SA",
            apellido: null,
            codigo_pais: "+54",
            telefono: "1199887766",
            email: "acme@test.com",
            direccion: "Av. 456",
            dni_cuil: null,
            cuit: "30-12345678-9",
            saldo_cuenta: -200,
            vehiculos_count: 0,
          },
        ],
        error: null,
      };
    });

    const { data, error } = await clienteService.getClientes(supabase, { limit: 50 });

    expect(error).toBeNull();
    expect(calledFn).toBe("rpc_clientes_listar");
    expect(calledParams).toEqual({
      p_search: null,
      p_tipo: null,
      p_saldo: null,
      p_limit: 50,
    });
    expect(data?.hasMore).toBe(false);
    expect(data?.rows).toEqual([
      {
        id: "c-1",
        nombre: "Juan Pérez",
        tipo_cliente: TipoCliente.PARTICULAR,
        codigo_pais: "+54",
        telefono: "1122334455",
        email: "juan@test.com",
        direccion: "Calle 123",
        dni_cuil: "30111222",
        saldo_cuenta: 1500.5,
        vehiculos_count: 2,
      },
      {
        id: "c-2",
        nombre: "ACME SA",
        tipo_cliente: TipoCliente.EMPRESA,
        codigo_pais: "+54",
        telefono: "1199887766",
        email: "acme@test.com",
        direccion: "Av. 456",
        cuit: "30-12345678-9",
        saldo_cuenta: -200,
        vehiculos_count: 0,
      },
    ]);
  });

  it("pasa filtros genéricos de búsqueda, tipo, saldo y detecta hasMore con el centinela", async () => {
    let calledParams: unknown = null;

    const supabase = createRpcFake((_fn, params) => {
      calledParams = params;
      return {
        data: [
          { id: "c-1", tipo_cliente: TipoCliente.EMPRESA, nombre: "E1", saldo_cuenta: 100, vehiculos_count: 1 },
          { id: "c-2", tipo_cliente: TipoCliente.EMPRESA, nombre: "E2", saldo_cuenta: 200, vehiculos_count: 0 },
          { id: "c-3", tipo_cliente: TipoCliente.EMPRESA, nombre: "E3", saldo_cuenta: 300, vehiculos_count: 0 },
        ],
        error: null,
      };
    });

    const { data, error } = await clienteService.getClientes(supabase, {
      search: "  acme  ",
      tipo: "empresa",
      saldo: "PENDIENTE",
      limit: 2,
    });

    expect(error).toBeNull();
    expect(calledParams).toEqual({
      p_search: "acme",
      p_tipo: "empresa",
      p_saldo: "PENDIENTE",
      p_limit: 2,
    });
    expect(data?.hasMore).toBe(true);
    expect(data?.rows).toHaveLength(2);
    expect(data?.rows.map((r) => r.id)).toEqual(["c-1", "c-2"]);
  });

  it("soporta todos los valores de saldo (PENDIENTE, AL_DIA, A_FAVOR) y lista vacía", async () => {
    const calls: unknown[] = [];
    const supabase = createRpcFake((_fn, params) => {
      calls.push(params);
      return { data: [], error: null };
    });

    for (const saldo of ["PENDIENTE", "AL_DIA", "A_FAVOR"] as const) {
      const { data, error } = await clienteService.getClientes(supabase, { saldo, limit: 25 });
      expect(error).toBeNull();
      expect(data).toEqual({ rows: [], hasMore: false });
    }

    expect(calls).toEqual([
      { p_search: null, p_tipo: null, p_saldo: "PENDIENTE", p_limit: 25 },
      { p_search: null, p_tipo: null, p_saldo: "AL_DIA", p_limit: 25 },
      { p_search: null, p_tipo: null, p_saldo: "A_FAVOR", p_limit: 25 },
    ]);
  });

  it("propaga el error si rpc_clientes_listar falla", async () => {
    const supabase = createRpcFake(() => ({
      data: null,
      error: { message: "RPC error" },
    }));

    const { data, error } = await clienteService.getClientes(supabase, {
      saldo: "PENDIENTE",
      limit: 50,
    });

    expect(data).toBeNull();
    expect(error?.message).toBe("RPC error");
  });
});
