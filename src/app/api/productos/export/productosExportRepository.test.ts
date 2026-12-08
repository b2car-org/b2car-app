import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { productosExportRepository } from "./productosExportRepository";

describe("productosExportRepository", () => {
  it("pagina más de 1000 filas de stocks usando keyset pagination por id", async () => {
    const firstBatch = Array.from({ length: 1000 }, (_, i) => ({
      id: `stk-${String(i).padStart(4, "0")}`,
      taller_id: "tal-1",
      cantidad: i,
      productos: { codigo: `C-${i}`, nombre: `Prod ${i}` },
    }));
    const secondBatch = [
      {
        id: "stk-1000",
        taller_id: "tal-1",
        cantidad: 10,
        productos: { codigo: "C-1000", nombre: "Prod 1000" },
      },
    ];

    const gt = vi.fn().mockResolvedValueOnce({ data: secondBatch, error: null });
    const limit = vi.fn()
      .mockReturnValueOnce(Promise.resolve({ data: firstBatch, error: null }))
      .mockReturnValueOnce({ gt });
    const order = vi.fn().mockReturnValue({ limit });
    const select = vi.fn().mockReturnValue({ order });
    const from = vi.fn().mockReturnValue({ select });
    const supabase = { from } as unknown as SupabaseClient;

    const res = await productosExportRepository.listStocksConProductos(supabase);

    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1001);
    expect(gt).toHaveBeenCalledWith("id", "stk-0999");
  });
});
