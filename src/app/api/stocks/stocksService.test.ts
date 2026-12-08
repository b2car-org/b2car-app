import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { stocksService } from "./stocksService";

function createQueryMock(result: { data: unknown[] | null; count: number | null; error: unknown }) {
  const range = vi.fn().mockResolvedValue(result);
  const orderCalls: Array<[string, { ascending: boolean }]> = [];
  const builder = {
    eq: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    order: vi.fn((col: string, opts: { ascending: boolean }) => {
      orderCalls.push([col, opts]);
      return builder;
    }),
    range,
  };
  const select = vi.fn().mockReturnValue(builder);
  const from = vi.fn().mockReturnValue({ select });
  return {
    supabase: { from } as unknown as SupabaseClient,
    from,
    select,
    builder,
    orderCalls,
    range,
  };
}

describe("stocksService.list", () => {
  it("consulta stocks con select exacto, filtros de taller/proveedor/búsqueda y range()", async () => {
    const mock = createQueryMock({
      data: [{ id: "stk-1", taller_id: "tal-1", producto_id: "prod-1", cantidad: 4 }],
      count: 1200,
      error: null,
    });

    const res = await stocksService.list(mock.supabase, {
      tallerId: "tal-1",
      search: "filtro",
      proveedorId: "prov-1",
      page: 3,
      pageSize: 50,
    });

    expect(mock.from).toHaveBeenCalledWith("stocks");
    expect(mock.select).toHaveBeenCalledWith(
      "*,productos!inner(*,productos_proveedores!inner(proveedor_id,codigo_proveedor,costo_referencia))",
      { count: "exact" }
    );
    expect(mock.builder.eq).toHaveBeenCalledWith("taller_id", "tal-1");
    expect(mock.builder.eq).toHaveBeenCalledWith(
      "productos.productos_proveedores.proveedor_id",
      "prov-1"
    );
    expect(mock.builder.or).toHaveBeenCalledWith(
      'nombre.imatch."filtro",codigo.imatch."filtro"',
      { referencedTable: "productos" }
    );
    expect(mock.orderCalls).toEqual([
      ["updated_at", { ascending: false }],
      ["id", { ascending: false }],
    ]);
    expect(mock.range).toHaveBeenCalledWith(100, 149);
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1);
    expect(res.total).toBe(1200);
    expect(res.page).toBe(3);
    expect(res.pageSize).toBe(50);
  });

  it("limita pageSize al máximo permitido (200) y usa select simple sin filtros", async () => {
    const mock = createQueryMock({
      data: [],
      count: 0,
      error: null,
    });

    const res = await stocksService.list(mock.supabase, { page: 0, pageSize: 5000 });

    expect(mock.select).toHaveBeenCalledWith("*,productos(*)", { count: "exact" });
    expect(mock.range).toHaveBeenCalledWith(0, 199);
    expect(res.page).toBe(1);
    expect(res.pageSize).toBe(200);
    expect(res.total).toBe(0);
  });

  it("selecciona productos_proveedores!inner con codigo_proveedor y costo_referencia al filtrar solo por proveedorId", async () => {
    const mock = createQueryMock({
      data: [],
      count: 0,
      error: null,
    });

    await stocksService.list(mock.supabase, { proveedorId: "prov-2" });

    expect(mock.select).toHaveBeenCalledWith(
      "*,productos!inner(*,productos_proveedores!inner(proveedor_id,codigo_proveedor,costo_referencia))",
      { count: "exact" }
    );
    expect(mock.builder.eq).toHaveBeenCalledWith(
      "productos.productos_proveedores.proveedor_id",
      "prov-2"
    );
    expect(mock.builder.or).not.toHaveBeenCalled();
  });
});
